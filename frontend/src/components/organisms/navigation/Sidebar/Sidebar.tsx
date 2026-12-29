import { Link, useLocation, useRoute } from "wouter";
import { Col } from "@components/atoms/Col";
import { Icon } from "@components/atoms/Icon";
import { Row } from "@components/atoms/Row";
import { useListRunners } from "@generated/api";
import { useI18n } from "@i18n";
import { findRunner } from "@utils/findRunner";
import { runnerHref } from "@utils/jobFilter";
import { sortRunners } from "@utils/sortRunners";
import styles from "./Sidebar.css";

interface SidebarProps {
  open: boolean;
  onToggle: () => void;
  /** Called when a link was followed. */
  onNavigate: () => void;
}

const sections = [
  { href: "/", name: "overview" },
  { href: "/jobs", name: "jobs" },
  { href: "/insights", name: "insights" },
  { href: "/runners", name: "runners" },
  { href: "/machine", name: "machine" },
  { href: "/settings", name: "settings" },
] as const;

/** The navigation between sections, with the runners as the contents of theirs. */
export function Sidebar({ open, onToggle, onNavigate }: SidebarProps) {
  return (
    <nav className={styles.root[open ? "open" : "closed"]}>
      <Col gap="lg">
        <Brand open={open} onToggle={onToggle} />
        <Col gap="xs" onClick={(event) => (event.target as Element).closest("a") && onNavigate()}>
          {sections.map((section) =>
            section.name === "runners" && open ? (
              <RunnerFolder key={section.href} />
            ) : (
              <SectionLink key={section.href} open={open} {...section} />
            ),
          )}
        </Col>
      </Col>
    </nav>
  );
}

/** The logo with the button that opens and closes the panel; stacked when there is no room. */
function Brand({ open, onToggle }: Omit<SidebarProps, "onNavigate">) {
  const { t } = useI18n();
  const Frame = open ? Row : Col;
  return (
    <Frame gap="xs">
      <Link href="/" className={styles.brand} title="SelfHostedAdmin">
        <img className={styles.logo} src="/logo.png" alt="SelfHostedAdmin" />
        {open && (
          <span className={styles.name}>
            SelfHosted<span className={styles.nameAccent}>Admin</span>
          </span>
        )}
      </Link>
      <button
        type="button"
        className={styles.item.off}
        onClick={onToggle}
        aria-expanded={open}
        aria-label={t.nav.toggle}
        title={t.nav.toggle}
      >
        <Icon name="panel" />
      </button>
    </Frame>
  );
}

type SectionLinkProps = (typeof sections)[number] & { open: boolean };

function SectionLink({ href, name, open }: SectionLinkProps) {
  const [path] = useLocation();
  // a detail screen belongs to the section of its list
  const active = path === href || path.startsWith(`${href}/`);
  const { t } = useI18n();
  return (
    <Link href={href} className={styles.item[active ? "on" : "off"]} title={t.nav[name]}>
      <Icon name={name} />
      {open && <span>{t.nav[name]}</span>}
    </Link>
  );
}

/** The runner list as a folder: its name opens the list, and the runners are nested in it. */
function RunnerFolder() {
  const { t } = useI18n();
  const [path] = useLocation();
  const [, shown] = useRoute("/runners/:runnerId");
  const { data } = useListRunners({ query: { refetchInterval: 3000 } });
  const runners = sortRunners(data?.data.runners ?? []);
  // the runner itself is marked instead when it is in the list
  const current = shown && findRunner(runners, shown.runnerId);
  const active = (path === "/runners" || path.startsWith("/runners/")) && !current;
  return (
    <div>
      <Link href="/runners" className={styles.item[active ? "on" : "off"]}>
        <Icon name="folder" />
        <span>{t.nav.runners}</span>
      </Link>
      {runners.length > 0 && (
        <ul className={styles.contents}>
          {runners.map(({ id, name }) => (
            <li key={id}>
              <Link
                href={runnerHref(id)}
                className={styles.runner[id === current?.id ? "on" : "off"]}
              >
                <Icon name="runners" />
                <span className={styles.runnerName}>{name}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
