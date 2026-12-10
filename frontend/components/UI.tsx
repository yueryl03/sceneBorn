"use client";
import {
  Boxes,
  Gem,
  House,
  Image as ImageIcon,
  Mountain,
  Navigation,
  PersonStanding,
  Signpost,
  Trees,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useRef,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
export const layerIcons: Record<string, LucideIcon> = {
  pine: Trees,
  player: PersonStanding,
  crystal: Gem,
  sign: Signpost,
  cottage: House,
  background: Mountain,
};
export function LayerIcon({ id, size = 15 }: { id: string; size?: number }) {
  const Icon = layerIcons[id] ?? ImageIcon;
  return <Icon size={size} strokeWidth={1.65} />;
}
export function Brand() {
  return (
    <a className="brand" href="/" aria-label="SceneBorn home">
      <span className="brand-icon">
        <Boxes size={27} strokeWidth={1.7} />
      </span>
      SceneBorn
    </a>
  );
}
export function IconButton({
  label,
  icon: Icon,
  active = false,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  icon: LucideIcon;
  active?: boolean;
}) {
  return (
    <button
      {...props}
      type="button"
      aria-label={label}
      title={label}
      className={
        "icon-btn " + (active ? "active " : "") + (props.className ?? "")
      }
    >
      <Icon size={16} strokeWidth={1.7} />
    </button>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="modal"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section>
        <header>
          <h2>{title}</h2>
          <IconButton label="Close dialog" icon={X} onClick={close} />
        </header>
        {children}
      </section>
    </dialog>
  );
}
export function DemoTag({ label = "Demo mode" }: { label?: string }) {
  return (
    <span className="demo-tag">
      <i />
      {label}
    </span>
  );
}
export function CategoryMark({ id }: { id: string }) {
  return (
    <span className={"category-mark " + id}>
      <LayerIcon id={id} size={19} />
    </span>
  );
}
export function ControlHint() {
  return (
    <span className="control-hint">
      <Navigation size={13} /> WASD or arrows to move <b>·</b> E to interact
    </span>
  );
}
