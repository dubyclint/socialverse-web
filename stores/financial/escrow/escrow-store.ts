import { defineStore } from 'pinia'

export const useEscrowStore = defineStore('escrow', {
  state: () => ({
    activeDisputes: [] as any[],
    loading: false
  }),
  actions: {
    /** Final P2P dispute decision through the server (staff access checked there). */
    async resolveDispute(tradeId: string, disputeId: string, action: 'released' | 'refunded', note = 'Decided from the disputes dashboard') {
      this.loading = true

      try {
        const data = await $fetch(`/api/p2p/trades/${tradeId}/decide`, {
          method: 'POST',
          body: { action: action === 'released' ? 'release' : 'cancel', note }
        })


        // Update local state by removing the resolved dispute
        this.activeDisputes = this.activeDisputes.filter(d => d.id !== disputeId)
        return data
      } catch (err) {
        console.error('Failed to resolve dispute:', err)
        throw err
      } finally {
        this.loading = false
      }
    }
  }
})
