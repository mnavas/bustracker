import Placeholder from "@/components/dashboard/Placeholder";

export default function ReportsPage() {
  return (
    <Placeholder
      title="Reports"
      version="v0.4"
      intro="Reports fill in once buses run with the driver app (v0.2) and attendance records itself (v0.3)."
      features={[
        { icon: "clock", title: "On-time performance", text: "Scheduled vs. actual arrival, per route and per day." },
        { icon: "student", title: "Attendance", text: "Who rode, who was absent, per student and per route." },
        { icon: "route", title: "Run history", text: "Every run's trail, duration and stops, played back on the map." },
        { icon: "driver", title: "Per driver", text: "Runs driven, punctuality and incidents." },
      ]}
    />
  );
}
