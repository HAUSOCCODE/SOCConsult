import PersonalConsultationDetails from "./PersonalConsultationDetails";

export default function FacultyAppointmentDetailsModal({
  appointment,
  onClose,
  children,
  opener,
  onAttendanceSubmitted,
}) {
  return <PersonalConsultationDetails appointment={appointment} opener={opener} onClose={onClose} onAttendanceSubmitted={onAttendanceSubmitted}>{children}</PersonalConsultationDetails>;
}
