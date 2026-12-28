import { Col } from "@components/atoms/Col";
import { Row } from "@components/atoms/Row";
import { SegmentedControl } from "@components/atoms/SegmentedControl";
import { Select } from "@components/atoms/Select";
import { JobResult, Runner } from "@generated/api";
import { useI18n } from "@i18n";
import { JobFilter } from "@utils/jobFilter";
import { JobType, Period, typeKey } from "@utils/jobStats";

interface FilterBarProps {
  filter: JobFilter;
  onChange: (filter: JobFilter) => void;
  runners: Pick<Runner, "id" | "name">[];
  /** The kinds of job to choose from. Leave it out where single jobs are not listed. */
  types?: JobType[];
}

const ALL = "";

/** The conditions of a screen about jobs. */
export function FilterBar({ filter, onChange, runners, types }: FilterBarProps) {
  const { t } = useI18n();
  const runnerOptions = new Map(runners.map((runner) => [runner.id, runner.name]));
  // a link can name a runner or a job that is gone
  if (filter.runnerId && !runnerOptions.has(filter.runnerId)) {
    runnerOptions.set(filter.runnerId, filter.runnerId);
  }
  const typeOptions = new Map(
    [...(types ?? []), ...(filter.type ? [filter.type] : [])].map((type) => [typeKey(type), type]),
  );
  return (
    <Col>
      <Row justify="start" wrap>
        <SegmentedControl
          options={Object.values(Period).map((value) => ({ value, label: t.period[value] }))}
          value={filter.period}
          onChange={(period) => onChange({ ...filter, period })}
        />
        <Select
          label={t.table.runner}
          options={[
            { value: ALL, label: t.filter.anyRunner },
            ...[...runnerOptions].map(([value, label]) => ({ value, label })),
          ]}
          value={filter.runnerId ?? ALL}
          onChange={(runnerId) => onChange({ ...filter, runnerId: runnerId || null })}
        />
        {types && (
          <Select
            label={t.table.job}
            options={[
              { value: ALL, label: t.filter.anyType },
              ...[...typeOptions].map(([value, type]) => ({
                value,
                label: `${type.repository ?? "—"}: ${type.workflow ?? "—"} / ${type.name}`,
              })),
            ]}
            value={filter.type ? typeKey(filter.type) : ALL}
            onChange={(key) => onChange({ ...filter, type: typeOptions.get(key) ?? null })}
          />
        )}
      </Row>
      {types && (
        <SegmentedControl<JobResult | typeof ALL>
          options={[
            { value: ALL, label: t.filter.anyResult },
            ...Object.values(JobResult).map((value) => ({ value, label: t.jobResult[value] })),
          ]}
          value={filter.result ?? ALL}
          onChange={(result) => onChange({ ...filter, result: result || null })}
        />
      )}
    </Col>
  );
}
