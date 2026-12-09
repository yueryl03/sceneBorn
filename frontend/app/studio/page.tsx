import { Studio } from "../../components/Studio";
import { ModeGate } from "../../components/ModeGate";
export const dynamic = "force-dynamic";
export default function StudioPage() {
  return (
    <ModeGate>
      <Studio />
    </ModeGate>
  );
}
