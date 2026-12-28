import { ComponentProps, useState } from "react";
import { useScrollReset } from "./useScrollReset";
import { Sidebar } from "@components/organisms/navigation";
import styles from "./AppLayout.css";

const STORAGE_KEY = "sidebar";
const NARROW = 768;

/** The frame shared by every page. */
export function AppLayout({ children }: ComponentProps<"main">) {
  const [open, setOpen] = useState(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === null ? window.innerWidth >= NARROW : Boolean(Number(stored));
  });
  useScrollReset();
  return (
    <div className={styles.root}>
      <Sidebar
        open={open}
        onToggle={() => {
          localStorage.setItem(STORAGE_KEY, String(Number(!open)));
          setOpen(!open);
        }}
        onNavigate={() => {
          // on a narrow screen the panel covers the page that was just chosen
          if (window.innerWidth < NARROW) setOpen(false);
        }}
      />
      <main className={styles.main}>{children}</main>
    </div>
  );
}
