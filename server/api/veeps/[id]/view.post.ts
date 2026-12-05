import { recordContentView } from '~/server/utils/content-view'

export default defineEventHandler(event => recordContentView(event, getRouterParam(event, 'id'), 'veep'))
