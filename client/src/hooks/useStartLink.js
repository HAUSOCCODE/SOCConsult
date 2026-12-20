import { useAuth } from "../context/AuthContext";

// Where the main button on the public pages leads. Someone who is already signed in goes
// back to their dashboard; "checking" is true until the saved session has been confirmed.
export default function useStartLink() {
  const { user, loading } = useAuth();
  return user
    ? { to: `/${user.role}/dashboard`, label: "Go to Dashboard", signedIn: true, checking: false }
    : { to: "/get-started", label: "Get Started", signedIn: false, checking: loading };
}
