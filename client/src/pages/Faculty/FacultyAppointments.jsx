import { useLocation } from "react-router-dom";
import FacultyConsultationsView from "../../components/appointments/FacultyConsultationsView";

// Following another link to this page (sidebar or dashboard) opens the tab named in that link.
export default function FacultyAppointments() { return <FacultyConsultationsView key={useLocation().key} />; }
