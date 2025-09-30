import { Badge } from '@/components/ui/badge';
import { EBStatus } from '@/types/eb';

interface EBStatusBadgeProps {
  status: EBStatus;
}

export function EBStatusBadge({ status }: EBStatusBadgeProps) {
  const getStatusVariant = (status: EBStatus) => {
    switch (status) {
      case 'Soumise':
        return 'bg-blue-100 text-blue-800 hover:bg-blue-100';
      case 'Validée':
        return 'bg-green-100 text-green-800 hover:bg-green-100';
      case 'Rejetée':
        return 'bg-red-100 text-red-800 hover:bg-red-100';
      case 'Implémentée':
        return 'bg-purple-100 text-purple-800 hover:bg-purple-100';
      default:
        return 'bg-gray-100 text-gray-800 hover:bg-gray-100';
    }
  };

  const getStatusIcon = (status: EBStatus) => {
    switch (status) {
      case 'Soumise':
        return '📝';
      case 'Validée':
        return '✅';
      case 'Rejetée':
        return '❌';
      case 'Implémentée':
        return '🚀';
      default:
        return '❓';
    }
  };

  return (
    <Badge className={`${getStatusVariant(status)} font-medium`}>
      <span className="mr-1">{getStatusIcon(status)}</span>
      {status}
    </Badge>
  );
}