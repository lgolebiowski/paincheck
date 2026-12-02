import { Navigate, Route, Routes } from 'react-router-dom';
import { joinWithCode } from './api/client';
import { History } from './screens/History';
import { Join } from './screens/Join';
import { PainCheck } from './screens/PainCheck';
import { savePatientId } from './storage/patient';

/** Keeps the new id and restarts the app with it (the API client and store are created at startup). */
function linkPhone(patientId: string) {
  savePatientId(patientId);
  window.location.replace('/');
}

/** Until the phone is linked to a patient, every path shows the join screen. A linked phone can still join again (e.g. a new code from staff). */
export function App({ linked, join = joinWithCode, onLinked = linkPhone }: {
  linked: boolean;
  join?: (code: string) => Promise<string | null>;
  onLinked?: (patientId: string) => void;
}) {
  const joinScreen = <Join join={join} onLinked={onLinked} />;
  return (
    <div className="phone">
      {linked ? (
        <Routes>
          <Route path="/" element={<PainCheck />} />
          {/* Notifications delivered before the lock-screen screen was removed point here. */}
          <Route path="/check" element={<Navigate to="/" replace />} />
          <Route path="/history" element={<History />} />
          <Route path="/join" element={joinScreen} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      ) : (
        joinScreen
      )}
    </div>
  );
}
