import React, { useEffect, useState } from 'react';
import { AppProvider, useAuth } from '../providers';
import { keys, readJson } from '../services';
import { Shell } from './Shell';
import { Splash } from './Splash';

export { Splash };

export function Gate() {
  const { restoring } = useAuth();
  // First launch opens on Tiffin Buddy's intro; after that, straight to Welcome.
  const [seenIntro, setSeenIntro] = useState<boolean | null>(null);
  useEffect(() => {
    void readJson<boolean>(keys.seenIntro, false).then(setSeenIntro);
  }, []);
  if (restoring || seenIntro === null) return <Splash />;
  return (
    <AppProvider startAt={seenIntro ? undefined : { name: 'intro' }}>
      <Shell />
    </AppProvider>
  );
}
