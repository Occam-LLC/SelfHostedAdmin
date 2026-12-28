import { Link, useLocation } from "wouter";
import { Col } from "@components/atoms/Col";
import { Icon } from "@components/atoms/Icon";
import { Row } from "@components/atoms/Row";
import { Select } from "@components/atoms/Select";
import { Locale, locales, useI18n } from "@i18n";
import styles from "./Sidebar.css";

interface SidebarProps {
  open: boolean;
  onToggle: () => void;
}

const sections = [
  { href: "/", name: "overview" },
  { href: "/jobs", name: "jobs" },
  { href: "/insights", name: "insights" },
  { href: "/runners", name: "runners" },
  { href: "/machine", name: "machine" },
] as const;

/** The navigation between sections, and the language choice. */
export function Sidebar({ open, onToggle }: SidebarProps) {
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
