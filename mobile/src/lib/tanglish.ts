export type KaasuVibe = 'tanglish' | 'classic';

export function getGreeting(vibe: KaasuVibe, hour: number): string {
  if (vibe === 'classic') {
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }
  if (hour < 12) return 'Vanakkam';
  if (hour < 17) return 'Enna plan';
  return 'Innaiku kanakku';
}

export function getVaultMoodLine(vibe: KaasuVibe, paise: number): string {
  if (vibe === 'classic') {
    if (paise < 0) return 'Liquid accounts are currently in deficit.';
    if (paise === 0) return 'Ready for your first balance or income entry.';
    if (paise < 500_000) return 'Building your liquid cash reserve.';
    if (paise < 2_500_000) return 'Steady cash cushion across active accounts.';
    if (paise < 10_000_000) return 'Strong available liquidity across accounts.';
    return 'High cash reserve maintained across accounts.';
  }
  if (paise < 0) return 'Kaiyila kaasu illa, vaayila dhosai illa — konjam paathu selavu pannunga.';
  if (paise === 0) return 'Fresh start maame — ippo thaan kanakku aarambam.';
  if (paise < 500_000) return 'Konjam konjamaa serudhu — keep going!';
  if (paise < 2_500_000) return 'Safe zone-la irukkom boss.';
  if (paise < 10_000_000) return 'Nalla irukku — reserve pakka!';
  return 'Solid reserve — enna maari vazhkai da ithu.';
}

export function getVaultTier(paise: number): string {
  if (paise < 0) return 'TIER 00 · DEFICIT';
  if (paise === 0) return 'TIER 01 · BASELINE';
  if (paise < 500_000) return 'TIER 02 · BUILDING';
  if (paise < 2_500_000) return 'TIER 03 · STEADY RESERVE';
  if (paise < 10_000_000) return 'TIER 04 · HIGH LIQUIDITY';
  return 'TIER 05 · BLACK RESERVE';
}

export function getKaasuCopy(vibe: KaasuVibe) {
  const t = vibe === 'tanglish';
  return {
    home: {
      quickKickers: t
        ? { expense: 'SELAVU', income: 'VARAVU', lend: 'KADAN KODU', repayment: 'THIRUPPI VAA' }
        : { expense: 'OUTFLOW', income: 'INFLOW', lend: 'RECEIVABLE', repayment: 'SETTLE' },
      overdueLead: t ? 'ALERT MAAME' : 'ATTENTION REQUIRED',
    },
    cards: {
      subtitle: t
        ? 'Swipe panradhu easy, bill due & limit track panradhu inga simple.'
        : 'Track card spends, credit limits, due dates, and bill payments cleanly.',
      utilHealthy: t ? 'Pakka control (< 30%)' : 'Healthy (< 30%)',
      utilModerate: t ? 'Konjam paathu swipe pannunga' : 'Moderate usage',
      utilHigh: t ? 'Limit pakkam vandhutom boss!' : 'High utilization',
      allClear: t ? 'NO DUES · NIMMATHI' : 'ALL CLEAR',
      emptyTitle: t ? 'Oru card-um illa pola?' : 'No credit cards added yet',
      emptyDesc: t
        ? 'Unnoda HDFC, ICICI, SBI, or Axis card add pannu — bill due marakkaama track pannalam.'
        : 'Add your credit cards to log spends, monitor utilization, and pay monthly bills.',
    },
    people: {
      subtitle: t
        ? 'Yaar namakku tharanum, naam yaarukku tharanum — ellam clear kanakku.'
        : 'Track what each person owes you and what you owe them independently.',
      emptyTitle: t ? 'Yaarum add pannala innum' : 'No people added yet',
      emptyDesc: t
        ? 'Friends, family, or office mates add pannu — kadan kanakku mix aagama track pannalam.'
        : 'Add contacts to track lending, borrowing, and repayments separately.',
    },
    loans: {
      subtitle: t
        ? 'EMI date marakkaama, principal & interest pakka-va track pannu.'
        : 'Track outstanding principal, scheduled EMIs, and overdue installments.',
      emptyTitle: t ? 'No loans, full freedom!' : 'No loans tracked yet',
      emptyDesc: t
        ? 'Loan edhavadhu irundhaa add pannu — EMI schedule automatic-aa varum.'
        : 'Add home, vehicle, personal, or credit card EMIs to monitor schedules.',
    },
    insights: {
      underBudgetSuffix: t
        ? 'balance irukku indha maasam — control pakka!'
        : 'remaining for this month.',
      overBudgetPrefix: t ? 'Budget cross aayiduchu by' : 'Exceeded monthly target by',
    },
    auth: {
      loginSubtitle: t
        ? 'Ulla vaanga — unnoda personal kanakku book waiting.'
        : 'Access your personal money book.',
      registerSubtitle: t
        ? 'Oru paisa kooda miss aagama track panna aarambikkalam.'
        : 'Start tracking your money in one place.',
    },
    placeholders: {
      expense: t ? 'Filter coffee, petrol, biryani, rent...' : 'Coffee, metro, rent...',
      income: t ? 'Salary credit, freelance, refund...' : 'Salary, invoice...',
      lendNotes: t ? 'Next month salary-la tharen nu sonnaan...' : 'Purpose or UPI reference...',
    },
    toasts: {
      expenseSaved: t ? 'Selavu note panniyachu!' : 'Expense recorded',
      incomeSaved: t ? 'Kaasu vandhuruchu! Account-la yeriduchu.' : 'Income recorded',
      transferSaved: t ? 'Indha account-la irundhu andha account-ku shift!' : 'Transfer recorded',
      adjustmentSaved: t ? 'Balance kanakku tally panniyachu.' : 'Balance adjusted',
      lendSaved: t ? 'Kadan kuduthachu — marakkaama vaangidunga!' : 'Lending recorded',
      borrowSaved: t ? 'Kadan vaangiyachu — time-ku thiruppi kuduthudunga.' : 'Borrowing recorded',
      repayReceived: t ? 'Ahaa! Kudutha kaasu thiruppi vandhuruchu!' : 'Repayment recorded',
      repayPaid: t ? 'Kadan theerndhuduchu — nimmathi!' : 'Repayment recorded',
      cardAdded: t ? 'Pudhu card add aayiduchu — limit paathu swipe pannunga!' : 'Credit card added',
      cardBillPaid: t ? 'Card bill settled! Zero tension.' : 'Card bill payment recorded',
      emiPaid: t ? 'Indha maasam EMI mudinjiduchu!' : 'EMI payment recorded',
      reversed: t ? 'Undo panniyachu — pazhaya balance back!' : 'Entry reversed',
    },
  };
}
