import { NexaLogo } from './NexaLogo';

interface MmdPulseLogoProps {
  accentColor?: string;
  size?: number;
  className?: string;
}

/**
 * Compatibility wrapper delegating to the unified NexaLogo mark.
 */
export function MmdPulseLogo({ size = 40, className }: MmdPulseLogoProps) {
  return <NexaLogo size={size} className={className} />;
}
