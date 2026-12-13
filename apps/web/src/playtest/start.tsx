import { mountCampaign } from '../campaign/player'
import { ruins } from '../campaign/ruins'
import { city } from '../metro/city'
import { lab } from '../lab/lab'
import { zero } from '../zero/zero'
import { handbook } from '../guide/kit'
import { Picker } from './Picker'

mountCampaign(ruins,[city,lab,zero],{
  ...handbook, Intro:props=><handbook.Intro {...props} memoryOnly/>,
},Picker)
