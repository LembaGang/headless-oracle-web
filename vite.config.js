import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        verify: resolve(__dirname, 'verify.html'),
        docs: resolve(__dirname, 'docs.html'),
        privacy: resolve(__dirname, 'privacy.html'),
        terms: resolve(__dirname, 'terms.html'),
        status: resolve(__dirname, 'status.html'),
        pricing: resolve(__dirname, 'pricing.html'),
        pricingMarketState: resolve(__dirname, 'pricing/market-state.html'),
        refund: resolve(__dirname, 'refund.html'),
        traction: resolve(__dirname, 'traction.html'),
        blog: resolve(__dirname, 'blog.html'),
        standards: resolve(__dirname, 'standards.html'),
        haltGate: resolve(__dirname, 'halt-gate.html'),
        dashboard: resolve(__dirname, 'dashboard.html'),
        witness: resolve(__dirname, 'witness.html'),
        auditors: resolve(__dirname, 'auditors.html'),
        proveAgentLog: resolve(__dirname, 'prove-agent-log.html'),
        about: resolve(__dirname, 'about.html'),
        evidence: resolve(__dirname, 'evidence.html'),
        evidenceCasePhysicalOrder: resolve(__dirname, 'evidence/cases/physical-order.html'),
        evidenceCaseHotelBooking: resolve(__dirname, 'evidence/cases/hotel-booking.html'),
        evidenceIntegration: resolve(__dirname, 'evidence/integration.html'),
        evidenceDatapoints: resolve(__dirname, 'evidence/datapoints.html'),
        evidenceForChargeflow: resolve(__dirname, 'evidence/for/chargeflow.html'),
        evidenceForJustt: resolve(__dirname, 'evidence/for/justt.html'),
        evidenceForChargebacks911: resolve(__dirname, 'evidence/for/chargebacks911.html'),
        errata2026Calendars: resolve(__dirname, 'errata-2026-calendars.html'),
        scorecardAgentLogTampering: resolve(__dirname, 'scorecard/agent-log-tampering.html'),
      },
    },
  },
  publicDir: 'public',
});
