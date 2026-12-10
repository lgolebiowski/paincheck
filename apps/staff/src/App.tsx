import { Navigate, Route, Routes } from 'react-router-dom';
import { Invite } from './screens/Invite';
import { PatientHistory } from './screens/PatientHistory';
import { Patients } from './screens/Patients';
import { SignIn } from './screens/SignIn';
import { useSession } from './session/Session';

export function App() {
  const { api } = useSession();
  return (
    // "fit": screens scroll inside the frame, so headers stay put and the Log visit sheet covers exactly the screen.
    <div className="phone fit">
      {api ? (
        <Routes>
          <Route path="/" element={<Patients />} />
          <Route path="/patients/:id" element={<PatientHistory />} />
          <Route path="/patients/:id/invite" element={<Invite />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      ) : (
        <SignIn />
      )}
    </div>
  );
}
