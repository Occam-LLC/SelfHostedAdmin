import { Redirect, Route, Switch, useSearch } from "wouter";
import { DashboardPage } from "@components/pages/DashboardPage";
import { InsightsPage } from "@components/pages/InsightsPage";
import { JobPage } from "@components/pages/JobPage";
import { JobsPage } from "@components/pages/JobsPage";
import { MachinePage } from "@components/pages/MachinePage";
import { NewRunnerPage } from "@components/pages/NewRunnerPage";
import { NotFoundPage } from "@components/pages/NotFoundPage";
import { RunnerPage } from "@components/pages/RunnerPage";
import { RunnersPage } from "@components/pages/RunnersPage";
import { SettingsPage } from "@components/pages/SettingsPage";
import { AppLayout } from "@components/templates/AppLayout";

export function Routes() {
  return (
    <AppLayout>
      <Switch>
        <Route path="/" component={DashboardPage} />
        <Route path="/jobs" component={JobsPage} />
        <Route path="/jobs/:jobId">{({ jobId }) => <JobPage key={jobId} jobId={jobId} />}</Route>
        <Route path="/history" component={HistoryRedirect} />
        <Route path="/insights" component={InsightsPage} />
        <Route path="/runners" component={RunnersPage} />
        <Route path="/runners/new" component={NewRunnerPage} />
        <Route path="/runners/:runnerId">
          {({ runnerId }) => <RunnerPage runnerId={runnerId} />}
        </Route>
        <Route path="/machine" component={MachinePage} />
        <Route path="/settings" component={SettingsPage} />
        <Route component={NotFoundPage} />
      </Switch>
    </AppLayout>
  );
}

/** The job list used to be at /history, with the same parameters. */
function HistoryRedirect() {
  const search = useSearch();
  return <Redirect to={search ? `/jobs?${search}` : "/jobs"} replace />;
}
