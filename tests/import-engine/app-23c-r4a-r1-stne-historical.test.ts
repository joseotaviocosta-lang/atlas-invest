import { describe, it, expect } from 'vitest';
import {
  detectAvenueLayout,
  parseAvenueTradeConfirmation,
} from '../../packages/import-engine/src/avenue-adapter';

describe('APP-23C-R4A-R1: Historical Apex Trade Confirmation (AVA0513)', () => {
  const sampleHistoricalText = `
Apex
Clearing
Corporation
350
N.
St.
Paul
Street
1300
Dallas,
TX
75201
Account
Number:
6AU­69434
JOSE
OTAVIO
STEIN
COSTA
723
RUA
EUGENI
CENTRO
99950000
TAPEJARA
BRAZIL
OFFICE
SERVING
YOU
AVENUE
SECURITIES
LLC

Account
cleared
by
Apex
Clearing
Corporation
350
N.
St.
Paul
Street
1300
Dallas,
Texas
75201
Page:
1
Account
Number:
6AU­69434
Account
Name:
JOSE
OTAVIO
STEIN
COSTA
ProcessDate:05/11/2021
Acct
Type
B/S
Trade
Date
Settle
Date
QTY
SYM
PRICE
Principal
COMM
Tran
Fee
Add'l
Fees
Tag
Number
Net
Amount
Trade#
M
K
T
C
A
P
1
B
05/11/21
05/13/21
2.59735
STNE
60.2537000
156.50
1.50
0.00
0.00
S3315
158.00
A
V
A0513
6
1
Desc:
***STONECO
LTD
CLASS
A
COMMON
SHARES
Interest/STTax:
0.00
CUSIP:
G85158106
Currency:
USD
ReportedPX:
MarkUp/Down:
Trailer:
SUMMARY
FOR
CURRENT
TRADE
DATE:
05/11/21
TOTAL
SHARES
BOUGHT:
2.60
TOTAL
DOLLARS
BOUGHT:
­158.00
TOTAL
SHARES
SOLD:
0.00
TOTAL
DOLLARS
SOLD:
0.00
  `.trim();

  it('detects AVENUE_TRADE_CONFIRMATION layout from newline-tokenized Apex stream', () => {
    const layout = detectAvenueLayout(sampleHistoricalText);
    expect(layout.isAvenue).toBe(true);
    expect(layout.layout).toBe('AVENUE_TRADE_CONFIRMATION');
    expect(layout.confidence).toBe('HIGH');
  });

  it('parses exact fields for historical STNE BUY (Trade# AVA0513)', () => {
    const parsed = parseAvenueTradeConfirmation(sampleHistoricalText);
    expect(parsed.accountNumber).toBe('6AU-69434');
    expect(parsed.clearingBroker).toBe('Apex Clearing Corporation');
    expect(parsed.office).toBe('AVENUE SECURITIES LLC');

    expect(parsed.candidates).toHaveLength(1);
    const candidate = parsed.candidates[0]!;

    expect(candidate.tradeDate).toBe('2021-05-11');
    expect(candidate.settlementDate).toBe('2021-05-13');
    expect(candidate.ticker).toBe('STNE');
    expect(candidate.operation).toBe('BUY');
    expect(candidate.rawOperation).toBe('B');
    expect(candidate.quantity).toBe('2.59735');
    expect(candidate.unitPrice).toBe('60.2537000');
    expect(candidate.principal).toBe('156.50');
    expect(candidate.commission).toBe('1.50');
    expect(candidate.transactionFee).toBe('0.00');
    expect(candidate.additionalFees).toBe('0.00');
    expect(candidate.fees).toBe('1.50');
    expect(candidate.netAmount).toBe('158.00');
    expect(candidate.currency).toBe('USD');
    expect(candidate.tradeNumber).toBe('AVA0513');
    expect(candidate.externalId).toBe('AVA0513');
    expect(candidate.cusip).toBe('G85158106');
    expect(candidate.description).toBe('***STONECO LTD CLASS A COMMON SHARES');
    expect(candidate.accountLabel).toBe('6AU-69434');
  });

  it('correctly interprets US date formatting 05/11/21 as 2021-05-11 without month-day inversion', () => {
    const parsed = parseAvenueTradeConfirmation(sampleHistoricalText);
    const candidate = parsed.candidates[0]!;
    expect(candidate.tradeDate).toBe('2021-05-11');
    expect(candidate.tradeDate).not.toBe('2021-11-05');
  });
});
