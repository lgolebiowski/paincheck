import { Navigate, Route, Routes } from 'react-router-dom';
import { AddPatient } from './screens/AddPatient';
import { Invite } from './screens/Invite';
import { PatientHistory } from './screens/PatientHistory';
import { Patients } from './screens/Patients';
import { SignIn } from './screens/SignIn';
import { useSession } from './session/Session';

export function App() {
  const { api } = useSession();
  return (
    <div className="phone">
      {api ? (
        <Routes>
          <Route path="/" element={<Patients />} />
          <Route path="/patients/new" element={<AddPatient />} />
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
