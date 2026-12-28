import { Link } from 'react-router';
import './start-game-button.css';

interface StartGameButtonReplicaProps {
  to?: string;
}

/**
 * 1:1 visual replica of the Start Game primary button wired to RookZen's internal route.
 */
export function StartGameButtonReplica({
  to = '/match?tc=5%2B0&tab=invite',
}: StartGameButtonReplicaProps) {
  return (
    <Link
      to={to}
      className="cc-button-component_08ae8e4 cc-button-primary_08ae8e4 cc-button-large_08ae8e4 cc-button-full_08ae8e4 sp-e1"
    >
      <span className="cc-button-one-line_08ae8e4 sp-e2">Start Game</span>
    </Link>
  );
}
