import hashlib
import json
import time
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

from fastapi import HTTPException
from google.auth.exceptions import DefaultCredentialsError
from google.genai.errors import APIError

from .models import Job, Options, StartJob
from .provider import MODEL, SDK_VERSION, Config, decompose, prompt
from .storage import Storage


class Jobs:
    def __init__(self, storage: Storage, config: Config, provider=decompose):
        self.store = storage
        self.cfg = config
        self.provider = provider
        self.pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="sceneborn")

    def usage(self, db):
        row = db.execute(
            "SELECT COALESCE(SUM(spent),0),COALESCE(SUM(reserved),0) FROM jobs"
        ).fetchone()
        return {
            "spent": round(row[0], 6),
            "reserved": round(row[1], 6),
            "limit": self.cfg.budget,
        }

    def quote(self, options: Options):
        self.store.path(options.sourceId)
        unit = self.cfg.price_1k if options.resolution == "1K" else self.cfg.price_2k
        cost = round((len(options.objects) + 1) * unit, 6)
        identity = [
            MODEL,
            SDK_VERSION,
            self.cfg.mode,
            self.cfg.project,
            options.sourceId,
            prompt(options),
            options.resolution,
            options.thinking,
            self.cfg.alpha_threshold,
            self.cfg.gcs_prefix,
            "raster-v1",
        ]
        key = hashlib.sha256(json.dumps(identity).encode()).hexdigest()
        quote_key = hashlib.sha256(
            f"{key}:{cost}:{self.cfg.budget}".encode()
        ).hexdigest()
        with self.store.db() as db:
            hit = db.execute(
                "SELECT id FROM jobs WHERE cache_key=? AND state='completed'", (key,)
            ).fetchone()
        return {
            "key": quote_key,
            "outputUsd": cost,
            "reserveUsd": round(cost + 0.10, 6),
            "cached": bool(hit),
            "model": MODEL,
        }, key

    def start(self, request: StartJob):
        if self.cfg.mode != "live":
            raise HTTPException(409, "Google decomposition is disabled in demo mode.")
        if not self.cfg.project:
            raise HTTPException(
                503,
                "Set GOOGLE_CLOUD_PROJECT on the backend and configure Application Default Credentials.",
            )
        options = Options.model_validate(request.model_dump())
        quote, key = self.quote(options)
        if request.quoteKey != quote["key"]:
            raise HTTPException(409, "Settings changed. Review a fresh estimate.")
        with self.store.db() as db:
            db.execute("BEGIN IMMEDIATE")
            previous = db.execute(
                "SELECT j.id,j.cache_key FROM requests r JOIN jobs j ON j.id=r.job WHERE r.key=?",
                (request.idempotencyKey,),
            ).fetchone()
            if previous:
                if previous["cache_key"] != key:
                    raise HTTPException(
                        409, "Idempotency key already belongs to another request."
                    )
                return previous["id"]
            match = db.execute(
                """SELECT id FROM jobs WHERE cache_key=? AND state IN ('completed','queued','running')
                                  ORDER BY created DESC LIMIT 1""",
                (key,),
            ).fetchone()
            new_job = match is None
            job_id = "j-" + uuid4().hex if new_job else match["id"]
            if new_job:
                usage = self.usage(db)
                if (
                    usage["reserved"] + usage["spent"] + quote["reserveUsd"]
                    > self.cfg.budget + 1e-8
                ):
                    raise HTTPException(
                        409,
                        "This request exceeds the available local development budget.",
                    )
                db.execute(
                    "INSERT INTO jobs(id,cache_key,state,source,reserved,created) VALUES(?,?,'queued',?,?,?)",
                    (job_id, key, options.sourceId, quote["reserveUsd"], time.time()),
                )
            db.execute(
                "INSERT INTO requests VALUES(?,?)", (request.idempotencyKey, job_id)
            )
        if new_job:
            self.pool.submit(self.run, job_id, options)
        return job_id

    def run(self, job_id, options):
        start = time.monotonic()
        with self.store.db() as db:
            db.execute("UPDATE jobs SET state='running' WHERE id=?", (job_id,))
        count, usage, estimated = 0, None, None
        try:
            reply = self.provider(
                self.cfg,
                options,
                self.store.path(options.sourceId).read_bytes(),
                job_id,
            )
            count, usage = reply.count, reply.usage
            unit = (
                self.cfg.price_1k if options.resolution == "1K" else self.cfg.price_2k
            )
            estimated = round(count * unit, 6)
            result = self.store.process(
                reply.images, len(options.objects) + 1, self.cfg.alpha_threshold
            )
            result.warnings.extend(reply.warnings)
            with self.store.db() as db:
                # Account for the output estimate plus headroom for unitemised text/input usage.
                db.execute(
                    """UPDATE jobs SET state='completed', result=?, latency=?, count=?, usage=?, estimate=?,
                              spent=MAX(reserved,?+.10), reserved=0 WHERE id=?""",
                    (
                        result.model_dump_json(),
                        time.monotonic() - start,
                        count,
                        json.dumps(usage),
                        estimated,
                        estimated,
                        job_id,
                    ),
                )
        except Exception as exc:
            code = getattr(exc, "code", None)
            message = {
                401: "Google authentication failed.",
                403: "Google denied access. Check ADC, project access and billing.",
                429: "Google rate limit reached. No automatic retry was made.",
                404: "Google could not find the project or model.",
            }.get(code)
            if isinstance(exc, DefaultCredentialsError):
                message = "Google credentials unavailable. Configure Application Default Credentials on the backend."
            if not message:
                message = (
                    str(exc)[:300]
                    if isinstance(exc, ValueError)
                    else f"Google request or asset processing failed ({type(exc).__name__})."
                )
            release = (
                isinstance(exc, DefaultCredentialsError)
                or isinstance(exc, APIError)
                and code in (400, 401, 403, 404, 429)
            )
            with self.store.db() as db:
                db.execute(
                    """UPDATE jobs SET state='failed', error=?,latency=?,count=?,usage=?,estimate=?,
                              reserved=CASE WHEN ? THEN 0 ELSE MAX(reserved,COALESCE(?,0)) END WHERE id=?""",
                    (
                        message,
                        time.monotonic() - start,
                        count,
                        json.dumps(usage),
                        estimated,
                        release,
                        estimated,
                        job_id,
                    ),
                )

    def get(self, job_id):
        with self.store.db() as db:
            row = db.execute("SELECT * FROM jobs WHERE id=?", (job_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Job not found")
        return Job(
            id=row["id"],
            state=row["state"],
            latency=row["latency"],
            count=row["count"],
            error=row["error"],
            usage=json.loads(row["usage"] or "null"),
            result=json.loads(row["result"] or "null"),
            estimatedOutputUsd=row["estimate"],
        )
