import { getCinemaSettings } from '~/server/utils/cinema'

export default defineEventHandler(async () => getCinemaSettings())
