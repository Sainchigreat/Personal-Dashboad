import { AppProvider, useApp } from "./lib/store";
import Shell from "./components/Shell";
import Forms from "./components/Forms";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import Work from "./pages/Work";
import MyDay from "./pages/MyDay";
import Review from "./pages/Review";
import Goals, { Week } from "./pages/Goals";
import Settings from "./pages/Settings";
import TeamWorkspace from "./pages/TeamWorkspace";
import TeamPortal from "./pages/TeamPortal";
import Cloud from "./pages/Cloud";
import { TeamProvider } from "./lib/team";

function Workspace() {
  const { page, auth } = useApp();
  const views = {
    command: <Dashboard />,
    day: <MyDay />,
    work: <Work />,
    week: <Week />,
    course: <Work />,
    studio: <Work />,
    chapter: <Work />,
    brand: <Work />,
    pipeline: <Work />,
    review: <Review />,
    goals: <Goals />,
    speakers: <Work />,
    team: <TeamWorkspace auth={auth} />,
    cloud: <Cloud />,
    settings: <Settings />,
  };
  return (
    <>
      <Shell>{views[page]}</Shell>
      <Forms />
    </>
  );
}
export default function App() {
  return (
    <AppProvider
      authView={(props) => <Auth {...props} />}
      teamView={(props) => (
        <TeamProvider>
          <TeamPortal {...props} />
        </TeamProvider>
      )}
    >
      <TeamProvider>
        <Workspace />
      </TeamProvider>
    </AppProvider>
  );
}
