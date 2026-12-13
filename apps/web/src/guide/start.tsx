import { mountCampaign } from '../campaign/player'
import { ruins } from '../campaign/ruins'
import { city } from '../metro/city'
import { lab } from '../lab/lab'
import { zero } from '../zero/zero'
import { handbook } from './kit'

mountCampaign(ruins,[city,lab,zero],handbook)
