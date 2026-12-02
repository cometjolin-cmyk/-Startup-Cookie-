import { useState } from 'react';
import { CookieStudioUI } from './components/CookieStudioUI';
import type { CookieCraftState } from './types/cookie';

export default function App() {
  const [, setReservedIcingPayload] = useState<CookieCraftState | null>(null);
  const [, setReservedCardPayload] = useState<CookieCraftState | null>(null);

  return (
    <main className="min-h-screen w-full bg-[#FDF8F2]">
      <CookieStudioUI
        onProceedToIcing={(craftState) => {
          setReservedIcingPayload(craftState);
        }}
        onProceedToCard={(craftState) => {
          setReservedCardPayload(craftState);
        }}
      />
    </main>
  );
}
