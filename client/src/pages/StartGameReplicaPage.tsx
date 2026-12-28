import { useEffect } from 'react';
import { StartGameButtonReplica } from '../components/replica/StartGameButtonReplica';

export function StartGameReplicaPage() {
  useEffect(() => {
    document.title = 'Start Game Button Replica — RookZen';
  }, []);

  return (
    <main className="mx-auto max-w-[960px] px-4 py-12 space-y-6">
      <div className="space-y-1">
        <h1 className="text-lg font-medium text-ink">
          1:1 Element Replica (248 × 48 px container)
        </h1>
        <p className="text-xs text-ink-3 font-mono">
          a.cc-button-component_08ae8e4.cc-button-primary_08ae8e4
        </p>
      </div>

      <div className="rz-card p-6 inline-block max-w-full">
        <div style={{ width: '248px', maxWidth: '100%' }}>
          <StartGameButtonReplica />
        </div>
      </div>
    </main>
  );
}
