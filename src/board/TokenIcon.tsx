import {
  Anchor,
  Bot,
  Car,
  Crown,
  Footprints,
  GraduationCap,
  Rocket,
  Shield,
} from 'lucide-react';
import type { TokenId } from '../engine/types';

interface TokenIconProps {
  token: TokenId;
  className?: string;
}

export function TokenIcon({ token, className = 'h-3.5 w-3.5' }: TokenIconProps) {
  switch (token) {
    case 'car':
      return <Car className={className} />;
    case 'hat':
      return <GraduationCap className={className} />;
    case 'ship':
      return <Anchor className={className} />;
    case 'rocket':
      return <Rocket className={className} />;
    case 'crown':
      return <Crown className={className} />;
    case 'boot':
      return <Footprints className={className} />;
    case 'thimble':
      return <Shield className={className} />;
    case 'robot':
      return <Bot className={className} />;
    default:
      return <Car className={className} />;
  }
}
