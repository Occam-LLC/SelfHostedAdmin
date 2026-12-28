import { Route, Switch } from "wouter";
import { DashboardPage } from "@components/pages/DashboardPage";
import { HistoryPage } from "@components/pages/HistoryPage";
import { InsightsPage } from "@components/pages/InsightsPage";
import { MachinePage } from "@components/pages/MachinePage";
import { RunnerPage } from "@components/pages/RunnerPage";
import { AppLayout } from "@components/templates/AppLayout";

export function Routes() {
  return (
    <AppLayout>
      <Switch>
        <Route path="/" component={DashboardPage} />
        <Route path="/history" component={HistoryPage} />
        <Route path="/insights" component={InsightsPage} />
        <Route path="/machine" component={MachinePage} />
        <Route path="/runners/:runnerId">
          {({ runnerId }) => <RunnerPage runnerId={decodeURIComponent(runnerId)} />}
        </Route>
      </Switch>
    </AppLayout>
  );
}
