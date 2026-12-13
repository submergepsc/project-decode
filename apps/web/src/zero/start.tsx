import { boot } from '../campaign/player'
import { ruins } from '../campaign/ruins'
import { city } from '../metro/city'
import { lab } from '../lab/lab'
import { zero } from './zero'

boot(zero, ruins, city, lab)
