import { Link, useRoute } from "wouter";
import { Col } from "@components/atoms/Col";
import { Dot } from "@components/atoms/Dot";
import { Icon } from "@components/atoms/Icon";
import { Row } from "@components/atoms/Row";
import { Select } from "@components/atoms/Select";
import { Text } from "@components/atoms/Text";
import { runnerStatuses } from "@configs/runnerStatuses";
import { Runner, useListRunners } from "@generated/api";
import { Locale, locales, useI18n } from "@i18n";
import styles from "./Sidebar.css";

interface SidebarProps {
  open: boolean;
  onToggle: () => void;
}

const sections = [
  { href: "/", name: "overview" },
  { href: "/history", name: "history" },
  { href: "/insights", name: "insights" },
  { href: "/machine", name: "machine" },
] as const;

/** The navigation between sections and runners, and the language choice. */
export function Sidebar({ open, onToggle }: SidebarProps) {
  const { data } = useListRunners({ query: { refetchInterval: 3000 } });
  const { locale, setLocale, t } = useI18n();
  return (
    <nav className={styles.root[open ? "open" : "closed"]}>
      <Col gap="lg">
        <Brand open={open} onToggle={onToggle} />
        <Col gap="xs">
          {sections.map((section) => (
            <SectionLink key={section.href} open={open} {...section} />
          ))}
        </Col>
        <Col gap="xs">
          {open && (
            <Text size="sm" color="muted">
              {t.nav.runners}
            </Text>
          )}
          {data?.data.runners.map((runner) => (
            <RunnerLink key={runner.id} runner={runner} open={open} />
          ))}
        </Col>
        <Select
          label={t.nav.language}
          value={locale}
          onChange={setLocale}
          options={Object.values(Locale).map((value) => ({
            value,
            label: locales[value][open ? "name" : "short"],
          }))}
        />
      </Col>
    </nav>
  );
}

/** The logo with the button that opens and closes the panel; stacked when there is no room. */
function Brand({ open, onToggle }: SidebarProps) {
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
  const [active] = useRoute(href);
  const { t } = useI18n();
  return (
    <Link href={href} className={styles.item[active ? "on" : "off"]} title={t.nav[name]}>
      <Icon name={name} />
      {open && <span>{t.nav[name]}</span>}
    </Link>
  );
}

function RunnerLink({ runner, open }: { runner: Runner; open: boolean }) {
  const href = `/runners/${encodeURIComponent(runner.id)}`;
  const [active] = useRoute(href);
  const { t } = useI18n();
  return (
    <Link href={href} className={styles.item[active ? "on" : "off"]} title={runner.name}>
      <Dot color={runnerStatuses[runner.status].color} label={t.runnerStatus[runner.status]} />
      {open && <span>{runner.name}</span>}
    </Link>
  );
}
