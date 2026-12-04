import logo from "@/assets/qblink-logo.png";

interface QueueStatusEmptyStateProps {
  title: string;
  description: string;
}

export function QueueStatusEmptyState({ title, description }: QueueStatusEmptyStateProps) {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <div className="text-center">
        <img src={logo} alt="Qblink" className="h-12 w-12 rounded-lg object-contain mx-auto mb-4" />
        <h1 className="text-xl font-bold text-foreground mb-2">{title}</h1>
        <p className="text-muted-foreground text-sm">{description}</p>
      </div>
    </div>
  );
}
