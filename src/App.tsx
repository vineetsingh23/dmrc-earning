import StationLoginPage from './components/stationLoginPage';
import RegisterWorkspace from './components/registerWorkspace';
import PwaUpdatePrompt from './components/pwaUpdatePrompt';
import { useStationAccess } from './hooks/useStationAccess';
import { isServerEnabled } from './lib/apiConfig';
import { stations } from './lib/registerTypes';

export default function App() {
  const { access, requestAccess, checkDevice, signInEmployee, registerEmployee, signOut, handleAccessLost } = useStationAccess();
  const openStation = access.phase === 'open' ? stations.find(station => station.name === access.stationName) : undefined;

  let page;
  if (access.phase === 'checking') {
    page = <main className="login-backdrop grid min-h-screen place-items-center p-4 text-login-text" role="status">Checking this PC…</main>;
  } else if (openStation) {
    page = <RegisterWorkspace key={openStation.name} station={openStation} onLogout={() => void signOut()} onAccessLost={handleAccessLost} />;
  } else {
    page = (
      <StationLoginPage
        stations={stations}
        onLogin={stationName => void requestAccess(stationName)}
        device={isServerEnabled ? { isChecking: false, outcome: access.phase === 'login' ? access.outcome : undefined, onCheckAgain: () => void checkDevice() } : undefined}
        employee={access.phase === 'login' && access.stationName ? {
          stationName: access.stationName,
          error: access.employeeError,
          onSignIn: signInEmployee,
          onRegister: registerEmployee,
        } : undefined}
        serverRequired={access.phase === 'server-required'}
      />
    );
  }

  return (
    <>
      {page}
      {import.meta.env.MODE !== 'file' && <PwaUpdatePrompt />}
    </>
  );
}
