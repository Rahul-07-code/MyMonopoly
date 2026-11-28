import { ArrowRightLeft, Building2, Dices, Gavel, Lock, Wifi } from 'lucide-react';
import { useUiStore } from '../../store/uiStore';
import { ModalShell } from './ModalShell';

export function HowToPlayModal() {
  const activeModal = useUiStore((s) => s.activeModal);
  const closeModal = useUiStore((s) => s.closeModal);

  if (activeModal !== 'howToPlay') return null;

  const sections = [
    {
      icon: Dices,
      title: 'Roll & Expand',
      body: 'Roll two dice on your turn to move clockwise around the board. Passing GO collects your salary. Rolling doubles grants another turn — three doubles in a row sends you to Detention.',
    },
    {
      icon: Building2,
      title: 'Own Full Sets & Build',
      body: 'Buy unowned properties you land on. Once you own every property in a color group, unimproved rent doubles and you can build Houses (up to 4) and a Hotel evenly across the set.',
    },
    {
      icon: Gavel,
      title: 'Live Auctions',
      body: 'If you decline to buy a property (and Auctions are enabled), all solvent players can bid live. Highest bidder wins the deed.',
    },
    {
      icon: ArrowRightLeft,
      title: 'Negotiate Trades',
      body: 'On your turn, propose trades of cash, unimproved properties, and Get Out of Jail cards with any other player.',
    },
    {
      icon: Lock,
      title: 'Detention & Mortgages',
      body: 'Escape Detention by rolling doubles within 3 tries, paying the fine, or using a Jail card. Mortgage unimproved properties anytime on your turn to raise cash.',
    },
    {
      icon: Wifi,
      title: 'Playing Over Local Wi-Fi (LAN)',
      body: 'Create a room on the host device and share the 6-character Room Code or invite link. Friends on the same Wi-Fi network can open your LAN address and join instantly.',
    },
  ];

  return (
    <ModalShell
      title="How to Play KMITCoons"
      subtitle="Classic property-trading rules & multiplayer guide"
      onClose={closeModal}
      maxWidthClass="max-w-2xl"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {sections.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.title} className="flex gap-3 rounded-xl bg-stone-50 p-3.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-stone-900">{s.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-stone-600">{s.body}</p>
              </div>
            </div>
          );
        })}
      </div>
    </ModalShell>
  );
}
