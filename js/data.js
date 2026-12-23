/* Seed data for the Aurelia online banking demo. Everything is fictional and
   lives entirely in the browser's localStorage. */
(function () {
  'use strict';

  const A = window.Aurelia;

  const CATEGORY_COLORS = {
    Housing: '#1E4D3D',
    Groceries: '#5B8F73',
    Dining: '#FF8A65',
    Utilities: '#E6B85C',
    Transport: '#7BA7B8',
    Shopping: '#C7A9E8',
    Entertainment: '#E79AB2',
    Travel: '#5CB4C6',
    Health: '#8BCB9C',
    Income: '#D7F36B',
    Transfer: '#C8CFC8',
    Other: '#A7B3AA'
  };

  const CATEGORY_ICONS = {
    Housing: 'house',
    Groceries: 'shopping-cart',
    Dining: 'utensils',
    Utilities: 'zap',
    Transport: 'car',
    Shopping: 'shopping-bag',
    Entertainment: 'film',
    Travel: 'plane',
    Health: 'heart-pulse',
    Income: 'briefcase',
    Transfer: 'repeat',
    Other: 'circle-dollar-sign'
  };

  const BUDGETS = {
    Housing: 2250,
    Groceries: 520,
    Dining: 280,
    Utilities: 260,
    Transport: 220,
    Shopping: 300,
    Entertainment: 120,
    Travel: 400,
    Health: 160
  };

  const GOAL_TONES = ['lime', 'sky', 'coral', 'sand'];

  function isoAt(daysFromNow, hour, minute) {
    const d = new Date();
    d.setDate(d.getDate() + daysFromNow);
    d.setHours(hour == null ? 12 : hour, minute == null ? 0 : minute, 0, 0);
    return d.toISOString();
  }

  function isoDay(daysFromNow) {
    const d = new Date();
    d.setDate(d.getDate() + daysFromNow);
    return A.isoDate(d);
  }

  function createInitialState(user) {
    const name = (user && user.name) || 'Alex Morgan';
    const email = (user && user.email) || A.DEMO.email;

    const accounts = [
      {
        id: 'chk',
        name: 'Everyday Checking',
        short: 'Checking',
        type: 'checking',
        number: '4821',
        routing: '084000042',
        balance: 14480.62,
        apy: '1.00% APY',
        note: 'Available now',
        icon: 'wallet',
        tone: 'forest',
        opened: 'Mar 2021'
      },
      {
        id: 'sav',
        name: 'High-Yield Savings',
        short: 'Savings',
        type: 'savings',
        number: '7390',
        routing: '084000042',
        balance: 16070.2,
        apy: '4.60% APY',
        note: 'Earning 4.60% APY',
        icon: 'piggy-bank',
        tone: 'lime',
        opened: 'Mar 2021'
      },
      {
        id: 'crd',
        name: 'Aurelia Platinum Card',
        short: 'Credit card',
        type: 'credit',
        number: '1184',
        routing: null,
        balance: -2100.0,
        creditLimit: 12000,
        apy: '0% intro APR',
        note: 'Payment due ' + A.fmtDate(isoDay(18), { month: 'short', day: 'numeric' }),
        icon: 'credit-card',
        tone: 'coral',
        opened: 'Jun 2022'
      }
    ];

    const transactions = [
      {
        id: 't01', date: isoAt(0, 9, 42), merchant: 'Blue Bottle Coffee', category: 'Dining',
        accountId: 'crd', amount: -6.75, status: 'posted', method: 'Credit card ••1184',
        note: 'Card present · San Francisco, CA'
      },
      {
        id: 't02', date: isoAt(-1, 18, 12), merchant: 'Whole Foods Market', category: 'Groceries',
        accountId: 'crd', amount: -86.42, status: 'pending', method: 'Credit card ••1184',
        note: 'Pending authorization · Market St.'
      },
      {
        id: 't03', date: isoAt(-2, 8, 0), merchant: 'Northwind Studio Payroll', category: 'Income',
        accountId: 'chk', amount: 4120.0, status: 'posted', method: 'Direct deposit',
        note: 'Pay period ending ' + A.fmtDate(isoDay(-6), { month: 'short', day: 'numeric' })
      },
      {
        id: 't04', date: isoAt(-2, 12, 26), merchant: 'Sweetgreen', category: 'Dining',
        accountId: 'crd', amount: -18.25, status: 'posted', method: 'Credit card ••1184',
        note: 'Lunch · Financial District'
      },
      {
        id: 't05', date: isoAt(-3, 13, 5), merchant: 'Green Bowl Kitchen', category: 'Dining',
        accountId: 'crd', amount: -32.4, status: 'posted', method: 'Credit card ••1184',
        note: 'Lunch with Maya'
      },
      {
        id: 't06', date: isoAt(-3, 22, 18), merchant: 'Lyft', category: 'Transport',
        accountId: 'crd', amount: -24.6, status: 'posted', method: 'Credit card ••1184',
        note: 'Ride home'
      },
      {
        id: 't07', date: isoAt(-4, 19, 2), merchant: "Trader Joe's", category: 'Groceries',
        accountId: 'crd', amount: -64.32, status: 'posted', method: 'Credit card ••1184',
        note: 'Weekly shop'
      },
      {
        id: 't08', date: isoAt(-5, 6, 0), merchant: 'Netflix', category: 'Entertainment',
        accountId: 'crd', amount: -22.99, status: 'posted', method: 'Credit card ••1184',
        note: 'Monthly subscription'
      },
      {
        id: 't09', date: isoAt(-5, 9, 15), merchant: 'Oakline Apartments', category: 'Housing',
        accountId: 'chk', amount: -2150.0, status: 'posted', method: 'ACH · Autopay',
        note: 'Rent · Unit 4B'
      },
      {
        id: 't10', date: isoAt(-6, 15, 31), merchant: 'Target', category: 'Shopping',
        accountId: 'crd', amount: -74.18, status: 'posted', method: 'Credit card ••1184',
        note: 'Home essentials'
      },
      {
        id: 't11', date: isoAt(-7, 10, 0), merchant: 'Transfer to High-Yield Savings', category: 'Transfer',
        accountId: 'chk', amount: -600.0, status: 'posted', method: 'Internal transfer',
        note: 'Monthly savings transfer', transferId: 'seed_tr_1'
      },
      {
        id: 't12', date: isoAt(-7, 10, 0), merchant: 'Transfer from Everyday Checking', category: 'Transfer',
        accountId: 'sav', amount: 600.0, status: 'posted', method: 'Internal transfer',
        note: 'Monthly savings transfer', transferId: 'seed_tr_1'
      },
      {
        id: 't13', date: isoAt(-8, 17, 44), merchant: 'CVS Pharmacy', category: 'Health',
        accountId: 'crd', amount: -41.2, status: 'posted', method: 'Credit card ••1184',
        note: 'Pharmacy'
      },
      {
        id: 't14', date: isoAt(-9, 23, 10), merchant: 'Uber', category: 'Transport',
        accountId: 'crd', amount: -18.4, status: 'posted', method: 'Credit card ••1184',
        note: 'Late-night ride'
      },
      {
        id: 't15', date: isoAt(-10, 5, 30), merchant: 'Spotify', category: 'Entertainment',
        accountId: 'crd', amount: -11.99, status: 'posted', method: 'Credit card ••1184',
        note: 'Premium · Individual'
      },
      {
        id: 't16', date: isoAt(-11, 13, 22), merchant: 'Southwest Airlines', category: 'Travel',
        accountId: 'crd', amount: -328.4, status: 'posted', method: 'Credit card ••1184',
        note: 'Flight to Austin'
      },
      {
        id: 't17', date: isoAt(-12, 6, 0), merchant: 'Forma Fitness', category: 'Health',
        accountId: 'crd', amount: -49.0, status: 'posted', method: 'Credit card ••1184',
        note: 'Monthly membership'
      },
      {
        id: 't18', date: isoAt(-13, 11, 35), merchant: 'Pixels & Co.', category: 'Income',
        accountId: 'chk', amount: 850.0, status: 'posted', method: 'ACH transfer',
        note: 'Freelance brand sprint'
      },
      {
        id: 't19', date: isoAt(-14, 4, 0), merchant: 'Interest earned', category: 'Income',
        accountId: 'sav', amount: 62.14, status: 'posted', method: 'Monthly interest',
        note: 'High-Yield Savings'
      },
      {
        id: 't20', date: isoAt(-16, 8, 0), merchant: 'Northwind Studio Payroll', category: 'Income',
        accountId: 'chk', amount: 4120.0, status: 'posted', method: 'Direct deposit',
        note: 'Pay period ending ' + A.fmtDate(isoDay(-20), { month: 'short', day: 'numeric' })
      },
      {
        id: 't21', date: isoAt(-17, 20, 14), merchant: 'Amazon', category: 'Shopping',
        accountId: 'crd', amount: -58.9, status: 'posted', method: 'Credit card ••1184',
        note: 'Household order'
      },
      {
        id: 't22', date: isoAt(-18, 16, 40), merchant: 'Shell', category: 'Transport',
        accountId: 'crd', amount: -47.2, status: 'posted', method: 'Credit card ••1184',
        note: 'Fuel'
      },
      {
        id: 't23', date: isoAt(-32, 8, 0), merchant: 'Northwind Studio Payroll', category: 'Income',
        accountId: 'chk', amount: 4120.0, status: 'posted', method: 'Direct deposit',
        note: 'Previous month payroll'
      },
      {
        id: 't24', date: isoAt(-35, 9, 10), merchant: 'Oakline Apartments', category: 'Housing',
        accountId: 'chk', amount: -2150.0, status: 'posted', method: 'ACH · Autopay',
        note: 'Previous month rent'
      },
      {
        id: 't25', date: isoAt(-36, 18, 30), merchant: 'Whole Foods Market', category: 'Groceries',
        accountId: 'crd', amount: -124.35, status: 'posted', method: 'Credit card ••1184',
        note: 'Previous month groceries'
      },
      {
        id: 't26', date: isoAt(-44, 4, 0), merchant: 'Interest earned', category: 'Income',
        accountId: 'sav', amount: 60.82, status: 'posted', method: 'Monthly interest',
        note: 'High-Yield Savings'
      }
    ];

    const bills = [
      {
        id: 'b1', name: 'City Electric & Gas', category: 'Utilities', amount: 142.8,
        dueDate: isoDay(3), icon: 'zap', tone: 'amber', autopay: true, accountId: 'chk', status: 'due'
      },
      {
        id: 'b2', name: 'Verizon Fios', category: 'Utilities', amount: 89.99,
        dueDate: isoDay(8), icon: 'wifi', tone: 'sky', autopay: false, accountId: 'chk', status: 'due'
      },
      {
        id: 'b3', name: 'Aqua Wellness Club', category: 'Health', amount: 49.0,
        dueDate: isoDay(15), icon: 'dumbbell', tone: 'coral', autopay: true, accountId: 'chk', status: 'due'
      },
      {
        id: 'b4', name: 'Oakline Apartments', category: 'Housing', amount: 2150.0,
        dueDate: isoDay(26), icon: 'building-2', tone: 'sage', autopay: true, accountId: 'chk', status: 'due'
      }
    ];

    const recipients = [
      {
        id: 'r1', name: 'Maya Chen', initials: 'MC', bank: 'Chase ••2210',
        detail: 'maya.chen@example.com', tone: 'peach', note: 'Dinner club'
      },
      {
        id: 'r2', name: 'Jordan Ellis', initials: 'JE', bank: 'First Harbor ••9034',
        detail: 'jordan.ellis@example.com', tone: 'sky', note: 'Splitting rent'
      },
      {
        id: 'r3', name: 'Sam Rivera', initials: 'SR', bank: 'Aurelia ••6602',
        detail: 'sam.rivera@example.com', tone: 'lime', note: 'Mountain trip'
      }
    ];

    const goals = [
      {
        id: 'g1', name: 'Japan escape', icon: 'plane', tone: 'lime',
        saved: 4240, target: 6000, note: 'Spring 2027 · flights + trains'
      },
      {
        id: 'g2', name: 'Rainy day fund', icon: 'shield', tone: 'sky',
        saved: 6800, target: 8000, note: 'Six months of calm'
      },
      {
        id: 'g3', name: 'New workspace', icon: 'house', tone: 'coral',
        saved: 1500, target: 4000, note: 'Desk, chair, and a very good lamp'
      }
    ];

    const cards = {
      debit: {
        id: 'debit', label: 'Everyday Debit', kind: 'Debit', accountId: 'chk',
        number: '5412 0000 0000 4821', last4: '4821', expiry: '09/29', cvv: '482',
        frozen: false, online: true, contactless: true, atm: true, dailyLimit: 1500, tone: 'forest'
      },
      credit: {
        id: 'credit', label: 'Platinum Credit', kind: 'Credit', accountId: 'crd',
        number: '4021 0000 0000 1184', last4: '1184', expiry: '04/30', cvv: '914',
        frozen: false, online: true, contactless: true, atm: false, dailyLimit: 3000, tone: 'coral'
      }
    };

    const scheduledTransfers = [
      {
        id: 'st1', fromId: 'chk', toType: 'account', toId: 'sav', amount: 600,
        cadence: 'Monthly', nextDate: isoDay(12), memo: 'Pay yourself first'
      },
      {
        id: 'st2', fromId: 'chk', toType: 'recipient', toId: 'r1', amount: 85,
        cadence: 'Monthly', nextDate: isoDay(7), memo: 'Dinner club'
      }
    ];

    const notifications = [
      {
        id: 'n1', title: 'Direct deposit received', icon: 'banknote', tone: 'green', read: false,
        body: '$4,120.00 from Northwind Studio landed in Everyday Checking.',
        createdAt: new Date(Date.now() - 2 * 3600000).toISOString()
      },
      {
        id: 'n2', title: "You're 71% to Japan", icon: 'plane', tone: 'lime', read: false,
        body: 'Your Japan escape goal crossed $4,200. Keep going.',
        createdAt: new Date(Date.now() - 6 * 3600000).toISOString()
      },
      {
        id: 'n3', title: 'Autopay coming up', icon: 'zap', tone: 'amber', read: true,
        body: 'City Electric & Gas ($142.80) is scheduled for ' + A.fmtDate(isoDay(3), { month: 'short', day: 'numeric' }) + '.',
        createdAt: new Date(Date.now() - 26 * 3600000).toISOString()
      }
    ];

    const monthlyHistory = [
      { income: 8040, spending: 4520 },
      { income: 8240, spending: 3980 },
      { income: 8090, spending: 4720 },
      { income: 8940, spending: 4210 },
      { income: 8560, spending: 3880 }
    ];

    return {
      version: 1,
      createdAt: new Date().toISOString(),
      user: { name: name, email: email },
      accounts: accounts,
      transactions: transactions,
      bills: bills,
      recipients: recipients,
      goals: goals,
      cards: cards,
      scheduledTransfers: scheduledTransfers,
      transfers: [],
      notifications: notifications,
      monthlyHistory: monthlyHistory,
      settings: {
        hideBalances: false
      }
    };
  }

  A.CATEGORY_COLORS = CATEGORY_COLORS;
  A.CATEGORY_ICONS = CATEGORY_ICONS;
  A.BUDGETS = BUDGETS;
  A.GOAL_TONES = GOAL_TONES;
  A.createInitialState = createInitialState;
})();
