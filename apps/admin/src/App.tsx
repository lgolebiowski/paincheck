import { Patients } from './screens/Patients';
import { SignIn } from './screens/SignIn';
import { useSession } from './session/Session';

/** One page: the patient list once signed in. A simple centred column rather than the phone frame the other apps use. */
export function App() {
  const { api } = useSession();
  return <div style={{ maxWidth: 720, margin: '0 auto' }}>{api ? <Patients /> : <SignIn />}</div>;
}
