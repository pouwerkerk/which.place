import { useEffect, useRef, type ReactNode } from "react";

type Props = {
  className?: string;
  as?: "ul" | "ol" | "div";
  "aria-label"?: string;
  children: ReactNode;
};

export default function ScrollFade({
  className = "",
  as: Content = "div",
  "aria-label": label,
  children,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = ref.current!;
    const update = () => {
      const remaining = list.scrollHeight - list.clientHeight - list.scrollTop;
      // Leave the last row clear, including at fractional scroll positions.
      const fade =
        remaining > 1 ? Math.min(64, list.clientHeight / 3, remaining) : 0;
      list.style.setProperty("--scroll-fade", fade + "px");
    };
    const observer = new ResizeObserver(update);
    observer.observe(list);
    // Expanding a run can change the content height without resizing the list.
    observer.observe(list.firstElementChild!);
    list.addEventListener("scroll", update);
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", update);
    };
  }, []);

  return (
    <div className={`scroll-fade ${className}`} ref={ref}>
      <Content aria-label={label}>{children}</Content>
    </div>
  );
}
