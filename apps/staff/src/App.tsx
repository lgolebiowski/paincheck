import { Navigate, Route, Routes } from 'react-router-dom';
import { AddPatient } from './screens/AddPatient';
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
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      ) : (
        <SignIn />
      )}
    </div>
  );
}
