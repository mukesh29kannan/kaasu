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

export function getKaasuCopy(vibe: KaasuVibe) {
  const isTanglish = vibe === 'tanglish';
  return {
    home: {
      quickKickers: isTanglish
        ? {
            expense: 'Selavu',
            income: 'Varavu',
            lend: 'Kadan Kodu',
            repayment: 'Thiruppi Vaa',
          }
        : {
            expense: 'Outflow',
            income: 'Inflow',
            lend: 'Receivable',
            repayment: 'Settle',
          },
      overdueLead: isTanglish ? 'Alert maame' : 'Attention required',
      cardsPromptTitle: isTanglish
        ? 'Card add pannu — spends & bills clear-aa track pannalam'
        : 'Add a credit card to track spends & bill payments',
      cardsPromptDesc: isTanglish
        ? 'Swipe panradhu easy, bill due marakkaama track panradhu inga simple.'
        : 'Monitors utilization, due dates, and bill settlements cleanly without double-counting expenses.',
    },
    cards: {
      subtitle: isTanglish
        ? 'Swipe panradhu easy, bill due & limit track panradhu inga simple.'
        : 'Track card spends, credit limits, statement due dates, and bill payments without double-counting expenses.',
      utilHealthy: isTanglish ? 'Pakka control (< 30%)' : 'Healthy (< 30%)',
      utilModerate: isTanglish ? 'Konjam paathu swipe pannunga' : 'Moderate usage',
      utilHigh: isTanglish ? 'Limit pakkam vandhutom boss!' : 'High utilization',
      allClearBadge: isTanglish ? 'NO DUES · NIMMATHI' : 'ALL CLEAR',
      emptyTitle: isTanglish ? 'Oru card-um illa pola?' : 'No credit cards added yet',
      emptyDesc: isTanglish
        ? 'Unnoda HDFC, ICICI, SBI, or Axis card add pannu — bill due marakkaama track pannalam.'
        : 'Add your HDFC, ICICI, SBI, or Amex cards to log card spends, monitor credit utilization, and pay monthly bills cleanly.',
    },
    people: {
      subtitle: isTanglish
        ? 'Yaar namakku tharanum, naam yaarukku tharanum — ellam clear kanakku.'
        : 'See what each person owes you and what you owe them.',
      emptyTitle: isTanglish ? 'Yaarum add pannala innum' : 'No people added yet',
      emptyDesc: isTanglish
        ? 'Friends, family, or office mates add pannu — kadan kanakku mix aagama track pannalam.'
        : 'Add friends, family, or colleagues to track independent lending, borrowing, and repayments.',
      emptyLendingTitle: isTanglish ? 'Yaarukkum kadan kudukala!' : 'No lending records found',
      emptyLendingDesc: isTanglish
        ? 'Romba nalla pazhakkam — aana friend-ku kuduthaa marakkaama inga note panniko.'
        : 'Record money you lend to track expected returns and partial repayments accurately.',
      emptyBorrowingTitle: isTanglish ? 'Kadan illaadha vazhkai!' : 'No borrowing records found',
      emptyBorrowingDesc: isTanglish
        ? 'Zero borrowing right now — full peace of mind.'
        : 'Record money you borrow to keep liabilities honest and track repayments clearly.',
    },
    loans: {
      subtitle: isTanglish
        ? 'EMI date marakkaama, principal & interest pakka-va track pannu.'
        : 'Track outstanding principal, scheduled payments and overdue installments.',
      emptyTitle: isTanglish ? 'No loans, full freedom!' : 'No loans tracked yet',
      emptyDesc: isTanglish
        ? 'Loan edhavadhu irundhaa add pannu — EMI schedule automatic-aa varum.'
        : 'Add home, vehicle, personal, or credit card EMIs to monitor schedules and payoff progress.',
    },
    insights: {
      underBudgetSuffix: isTanglish
        ? 'balance irukku indha maasam — control pakka!'
        : 'remaining for this month.',
      overBudgetPrefix: isTanglish ? 'Budget cross aayiduchu by' : 'Exceeded monthly target by',
      overBudgetSuffix: isTanglish ? '— konjam hold pannunga boss.' : '.',
    },
    modals: {
      expensePlaceholder: isTanglish
        ? 'Filter coffee, petrol, biryani, rent...'
        : 'Coffee, metro, rent...',
      incomePlaceholder: isTanglish ? 'Salary credit, freelance, refund...' : 'Salary, invoice...',
      lendNotesPlaceholder: isTanglish
        ? 'Next month salary-la tharen nu sonnaan...'
        : 'Purpose, terms, or UPI reference...',
    },
    toasts: {
      expenseSaved: (paise: number) =>
        isTanglish
          ? paise >= 500_000
            ? 'Periya selavu boss — note panniyachu!'
            : 'Selavu note panniyachu!'
          : 'Transaction recorded',
      incomeSaved: isTanglish ? 'Kaasu vandhuruchu! Account-la yeriduchu.' : 'Transaction recorded',
      transferSaved: isTanglish
        ? 'Indha account-la irundhu andha account-ku shift!'
        : 'Transaction recorded',
      adjustmentSaved: isTanglish ? 'Balance kanakku tally panniyachu.' : 'Transaction recorded',
      personAdded: isTanglish ? 'Person ledger-la add aayiduchu.' : 'Person added to ledger',
      lendSaved: isTanglish
        ? 'Kadan kuduthachu — marakkaama vaangidunga!'
        : 'Lending record created',
      borrowSaved: isTanglish
        ? 'Kadan vaangiyachu — time-ku thiruppi kuduthudunga.'
        : 'Borrowing record created',
      repaymentReceived: isTanglish
        ? 'Ahaa! Kudutha kaasu thiruppi vandhuruchu!'
        : 'Repayment recorded & balances updated',
      repaymentPaid: isTanglish
        ? 'Kadan theerndhuduchu — nimmathi!'
        : 'Repayment recorded & balances updated',
      cardAdded: isTanglish
        ? 'Pudhu card add aayiduchu — limit paathu swipe pannunga!'
        : 'Credit card added',
      accountAdded: isTanglish ? 'Pudhu account add aayiduchu.' : 'Account added',
      cardBillPaid: isTanglish
        ? 'Card bill settled! Zero tension.'
        : 'Credit card bill payment recorded',
      emiPaid: isTanglish ? 'Indha maasam EMI mudinjiduchu!' : 'EMI payment recorded',
      prepaymentPaid: isTanglish ? 'Loan prepayment recorded — mass!' : 'Loan prepayment recorded',
      reversed: isTanglish ? 'Undo panniyachu — pazhaya balance back!' : 'Entry reversed',
      loginSuccess: isTanglish ? 'Vaanga boss! Kanakku paakalam.' : 'Welcome back to KAASU',
      registerSuccess: isTanglish ? 'Vanakkam! Kaasu account ready.' : 'Welcome to KAASU',
    },
    auth: {
      loginSubtitle: isTanglish
        ? 'Ulla vaanga — unnoda personal kanakku book waiting.'
        : 'Access your personal money book.',
      registerSubtitle: isTanglish
        ? 'Oru paisa kooda miss aagama track panna aarambikkalam.'
        : 'Start tracking your money in one place.',
    },
  };
}
