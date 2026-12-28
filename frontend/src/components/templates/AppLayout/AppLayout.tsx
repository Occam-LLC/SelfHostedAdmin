import { ComponentProps, useState } from "react";
import { useScrollReset } from "./useScrollReset";
import { Sidebar } from "@components/organisms/navigation";
import styles from "./AppLayout.css";

const STORAGE_KEY = "sidebar";

/** The frame shared by every page. */
export function AppLayout({ children }: ComponentProps<"main">) {
  const [open, setOpen] = useState(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === null ? window.innerWidth >= 768 : Boolean(Number(stored));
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
      />
      <main className={styles.main}>{children}</main>
    </div>
  );
}
