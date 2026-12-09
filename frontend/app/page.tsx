import { Landing } from "../components/Landing";
import { ModeGate } from "../components/ModeGate";
export const dynamic = "force-dynamic";
export default function Home() {
  return (
    <ModeGate>
      <Landing />
    </ModeGate>
  );
}
