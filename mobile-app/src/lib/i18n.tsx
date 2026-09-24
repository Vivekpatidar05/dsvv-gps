import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'

const KEY = 'dsvv-gps.language'
/** The audio guide's own preference — kept in step when the app language changes. */
const NARRATION_KEY = 'dsvv-gps.narration-language'

export type Language = 'en' | 'hi'

/**
 * Every phrase the interface says, in English and Hindi.
 *
 * One flat table rather than per-screen files: the whole app speaks a few
 * hundred phrases, and a single table makes a missing Hindi entry a type
 * error rather than a runtime fallback. Content that comes from the database
 * (names, descriptions) is not translated here — the audio guide already
 * carries its own Hindi track.
 *
 * Placeholders use {curly} names and are filled by `t(key, vars)`.
 */
const en = {
  // Tabs
  tabHome: 'Discover',
  tabMap: 'Map',
  tabBuildings: 'Places',
  tabTourist: 'Explore',

  // Campus experience
  tabSaved: 'Saved',
  tabMore: 'More',
  discoveryGreeting: 'NAMASTE. MAKE YOURSELF AT HOME.',
  discoveryTitle: 'A place to find\nyour own path.',
  discoveryBody: 'Discover the spaces, stories\nand spirit of DSVV.',
  heroShowSlide: 'Show {name}',
  heroPlaceBody: 'Its story, its photographs and the walk there.',
  worthDiscovering: 'Worth discovering',
  placesEyebrow: 'EVERY DESTINATION, WITHIN REACH',
  placesTitle: 'Find your next stop.',
  placesSubtitle: 'A classroom, a quiet corner, a new discovery.',
  searchPlaces: 'Search buildings and places…',
  savedEyebrow: 'YOUR PERSONAL COLLECTION',
  savedTitle: 'Your saved places.',
  savedSubtitle: 'Keep the places that speak to you close.',
  savedEmptyTitle: 'Make it your campus.',
  savedEmptyBody: 'Tap a bookmark on any place to build your collection.',
  searchSaved: 'Search saved places…',
  savePlace: 'Save {name}',
  unsavePlace: 'Remove {name} from saved places',
  saveFailed: 'Could not save your change. Please try again.',
  savedLoadFailed: 'Your saved places could not be loaded. Please reopen the app.',
  sortPlaces: 'Sort places',
  sortName: 'Name A–Z',
  sortFeatured: 'Featured',
  sortNearest: 'Nearest first',
  moreEyebrow: 'THOUGHTFULLY YOURS',
  moreTitle: 'Your campus companion.',
  moreWelcome: 'Welcome to DSVV.',
  moreWelcomeBody: 'Explore freely. No account needed.',
  yourExperience: 'YOUR EXPERIENCE',
  readyForVisit: 'READY FOR YOUR VISIT',
  pearlAppearance: 'Pearl & Champagne',
  obsidianAppearance: 'Obsidian & Champagne',
  guideStory: 'Let the campus tell its story.',
  guideStoryBody: 'Choose a place and listen to its audio guide',
  scanCampusSign: 'Scan a campus sign',
  scanCampusSignBody: 'Discover a place through its QR code',
  campusCollection: 'THE CAMPUS COLLECTION',
  personalAudio: 'YOUR PERSONAL AUDIO COMPANION',
  hearStory: 'Hear the story behind the place',

  // Home
  // Two lines, split where the university's own lockup splits it.
  universityName: 'Dev Sanskriti\nVishwavidyalaya',
  campusLocation: 'HARIDWAR, INDIA',
  campusUniversity: 'DEV SANSKRITI VISHWAVIDYALAYA',
  campusExplore: 'Explore the campus',
  campusOfflineTitle: 'Take the campus with you',
  campusOfflineBody: 'Save the map before you step out',
  campusExploreTitle: 'A little wonder, everywhere.',
  campusExploreBody: 'Discover temples, gardens and campus heritage.',
  goodMorning: 'Good morning',
  goodAfternoon: 'Good afternoon',
  goodEvening: 'Good evening',
  university: 'Dev Sanskriti Vishwavidyalaya · Haridwar',
  searchHome: 'Where would you like to go?',
  awayTapWalk: '{distance} away · tap to walk there',
  actionMap: 'Campus map',
  actionTourist: 'Heritage',
  actionTour: '360° campus tour',
  actionTourBody: 'Look around from anywhere',
  actionTourOffline: 'Needs a connection',
  tourFailed: 'Could not open the 360° tour.',
  startExploring: 'Start exploring',
  seeAll: 'See all',
  placeOne: '1 place',
  placeMany: '{n} places',
  homeEmpty: 'Places appear here once they are added in the admin dashboard.',
  onCampusPlace: 'On campus',

  // Categories
  catAll: 'All',
  catAcademic: 'Academic',
  catHostel: 'Hostel',
  catTemple: 'Temple',
  catTemples: 'Temples',
  catAdmin: 'Admin',
  catSports: 'Sports',
  catFacility: 'Facility',
  catHeritage: 'Heritage',
  catGarden: 'Gardens',
  catResearch: 'Research',
  catPhoto: 'Photo',

  // Map
  searchBuilding: 'Search any building…',
  loadingCampus: 'Loading campus…',
  nothingMatchesFilter: 'Nothing matches that filter.',
  tapToRetry: 'Tap to retry.',
  filterTourist: 'Tourist',
  filterPhoto: 'Photo',
  wholeCampus: 'Whole campus',

  // Place sheet
  kindBuilding: 'Campus building',
  kindSpot: 'Heritage site',
  kindPhoto: 'Photo spot',
  minWalkDistance: '{mins} min walk · {distance}',
  details: 'Details',
  navigate: 'Navigate',
  aboutPlace: 'About this place',
  routeShown: ' · route shown on the map',

  // Buildings list
  loading: 'Loading…',
  nothingMatches: 'Nothing matches',
  tryDifferentSearch: 'Try a different search, or choose another category.',
  distanceAway: '{distance} away',
  placeWord: 'Place',

  // Tourist list
  nSpotsNearYou: '{n} spots near you',
  oneSpotNearYou: '1 spot near you',
  nHeritageOnCampus: '{n} heritage sites on campus',
  oneHeritageOnCampus: '1 heritage site on campus',
  nothingPublished: 'Nothing published yet',
  spotsAppear: 'Temples and heritage sites appear here once they are added in the admin dashboard.',
  noPhotosBadge: 'No photos',

  // Offline screen
  offlineUse: 'Offline use',
  offlineLede:
    'Campus signal is patchy in places. Everything you have already opened is saved on this phone; downloading the map as well means the app keeps working with no connection at all.',
  campusMapCard: 'Campus map',
  mapDownloaded: 'Downloaded — the map works with no connection.',
  mapDownloadHint: 'Around 10–30 MB. Do this on wifi before you set off.',
  downloadCampusMap: 'Download campus map',
  noPlacesToCover: 'No places to cover yet',
  downloadingPct: 'Downloading… {pct}%',
  savedOnPhone: 'Saved on this phone',
  remove: 'Remove',
  savedInfo: 'Saved information',
  savedItems: '{n} saved items, {size}. Photos are stored separately by the system.',
  nothingSavedYet: 'Nothing saved yet. Browsing the map and opening places saves them here.',
  clearSaved: 'Clear saved information',
  downloadFailed: 'The map download failed.',
  satelliteNeedsNet: 'The satellite view still needs a connection.',

  // Detail screens
  about: 'About',
  gallery: 'Gallery',
  lookAround: 'Look around in 360°',
  hours: 'Hours',
  floors: 'Floors',
  capacity: 'Capacity',
  contact: 'Contact',
  categoryLabel: 'Category',
  stepFree: 'Step-free',
  openTill: 'Open now · till {time}',
  closedOpens: 'Closed · opens {time}',
  floorOne: '1 floor',
  floorMany: '{n} floors',
  readMore: 'Read more',
  showLess: 'Show less',
  distMins: '{distance} · ~{mins} min',
  buildingTitle: 'Building',
  touristSpotTitle: 'Tourist spot',
  notFound: 'Not found',
  notFoundBody:
    'This QR code points at something that is no longer published. The sign may be out of date.',
  couldNotLoad: 'Could not load this place',
  spiritualSignificance: 'Spiritual significance',
  visiting: 'Visiting',
  bestTime: 'Best time',
  period: 'Period',
  dressCode: 'Dress code',
  photography: 'Photography',
  allowed: 'Allowed',
  notPermitted: 'Not permitted',
  photosAllowed: 'Photos allowed',
  noPhotography: 'No photography',
  bestPrefix: 'Best: {time}',
  shareMessage: '{name} — find it on the DSVV campus with the DSVV GPS app: {link}',

  // Audio guide
  playingAudioGuide: 'Playing audio guide',
  inLanguage: 'In {lang}',
  autoPlayArrival: 'Play automatically on arrival',
  noVoiceInstalled:
    'No {lang} voice on this phone, so it will read in another accent. Add one under Settings → Languages → Text-to-speech.',

  // Photo gallery
  noPhotosYet: 'No photos yet for this place.',
  nOfM: '{n} of {m}',

  // Navigate
  planningWalk: 'Planning your walk…',
  youHaveArrived: 'You have arrived',
  isRightHere: '{name} is right here.',
  done: 'Done',
  tryAgain: 'Try again',
  anyRoute: 'Any route',
  stepFreeRoute: 'Step-free route',
  start: 'Start',
  compass: 'Compass',
  followingCampusPaths: 'Following DSVV campus paths',
  leftRouteReplanning: 'You have left the route — replanning…',
  weakGps: 'Weak GPS signal — directions may lag. Move away from buildings.',
  then: 'Then',
  arriveAt: '{time} · arrive {clock}',
  minWalk: '{n} min walk',
  lessThanMinute: 'less than a minute',
  roadsNotice:
    'This route follows mapped roads. Campus footpaths are not in the map data, so the direct walk is shorter — the compass guide may serve you better.',
  noStepFreeRoute:
    'No step-free route to this place has been mapped yet. Turn off step-free to see the ordinary walk.',
  locationNeeded: 'Location permission is needed to draw a route from where you are.',
  couldNotPlan: 'Could not plan a route.',
  yourDestination: 'your destination',

  // Onboarding
  obNavigateTitle: 'Navigate with ease',
  obNavigateBody:
    'Find any building on DSVV’s 93-acre campus in seconds, and get walked there step by step.',
  obListenTitle: 'Listen as you walk',
  obListenBody:
    'Every place has an audio guide in English and Hindi — it starts by itself when you arrive.',
  obScanTitle: 'Scan any signboard',
  obScanBody: 'Point your camera at the QR code on a campus sign to open that place instantly.',
  skip: 'Skip',
  next: 'Next',
  getStarted: 'Get started',

  // About
  aboutApp: 'About this app',
  aboutLede:
    'A guide to a 93-acre campus: find any building, hear its story in three languages, and walk there without asking directions.',
  whatYouCanDo: 'What you can do',
  featFindTitle: 'Find any place',
  featFindBody:
    'Every building and heritage site, colour-coded on the map or listed nearest-first.',
  featWalkTitle: 'Walk there',
  featWalkBody: 'A route on the map, or a camera view with an arrow pointing the way.',
  featListenTitle: 'Listen as you go',
  featListenBody: 'Audio guides in English and Hindi, read aloud on your phone.',
  settings: 'Settings',
  appearance: 'Appearance',
  appearanceHint: 'Auto follows your phone, and switches with it at sunset.',
  language: 'Language',
  languageHint: 'The whole app in English or Hindi. Audio guides follow along.',
  offlineLinkTitle: 'Offline use',
  offlineLinkBody: 'Download the campus map before you set off',
  privacyNote:
    'This app collects nothing that identifies you. Gate check-ins, places opened or reached, junctions passed on a guided walk and the paths it used are counted anonymously — no name, no account, no device identifier. The shape of a walk is sent only if you switch on “Share my walks”, with its first and last 100 m removed. Group mode passes positions between the phones in a group and stores none of them.',

  // Offline toast / notice
  offlineToast: 'Offline — using saved campus data',
  backOnline: 'Back online',
  offlineShowing: 'Offline — showing campus information {age}.',
  savedEarlier: 'saved earlier',
  savedJustNow: 'saved just now',
  savedMinutesAgo: 'saved {n} min ago',
  savedHoursAgo: 'saved {n} h ago',
  savedDaysAgo: 'saved {n} days ago',

  // Scan
  scanTitle: 'Scan a QR code',
  scanHint: 'Point the camera at the code on a campus signboard',
  scanRejected: 'That is not a DSVV GPS code. Look for the saffron and indigo signboard.',
  torchOn: 'Torch',
  torchOff: 'Torch off',
  cameraNeeded: 'Camera access needed',
  cameraScanBody:
    'The signboards around campus carry a QR code. Scanning one opens that place with its photos and audio guide.',
  allowCamera: 'Allow camera',
  openSettings: 'Open settings',
  cameraBlockedHint:
    'Camera access was declined earlier, so it has to be re-enabled in Android settings.',

  // Compass (AR) guide
  arTitle: 'Guide me',
  arCameraBody: 'The guide points an arrow over the camera view towards {name}.',
  arLocationOff:
    'Location is off, so the arrow cannot point anywhere. Turn it on in Android settings and reopen this screen.',
  arFinding:
    'Finding your position — step outside if you are indoors, and move the phone in a figure of eight to settle the compass.',
  arArrivedAt: 'You have arrived at {name}.',
  arHead: '{time} · head {dir}',
  arAccuracy:
    'Position accurate to about {n} m — the arrow may wander under trees or between buildings.',
  dirN: 'north',
  dirNE: 'north-east',
  dirE: 'east',
  dirSE: 'south-east',
  dirS: 'south',
  dirSW: 'south-west',
  dirW: 'west',
  dirNW: 'north-west',

  // Gate check-in
  checkinTitle: 'Welcome',
  checkingIn: 'Checking you in…',
  checkinWelcome: 'Welcome to Dev Sanskriti Vishwavidyalaya',
  checkinAlready: 'You are already checked in',
  checkinCounted:
    'Your visit has been counted anonymously — no name, no phone number, nothing that identifies you.',
  checkinRepeat:
    'We counted your arrival a short while ago, so this scan was not counted again.',
  checkinFailed: 'Could not check you in',
  checkinFailedBody: '{message} You can still use the map and audio guides.',
  checkinUnreachable: 'Could not reach the campus service.',
  checkinBusy: 'The campus service is busy just now.',
  exploreCampus: 'Explore the campus',

  nothingSavedOffline: 'No connection, and nothing saved on this phone yet.',

  // 360° panorama
  dragToLookAround: 'Drag to look around',

  noFixYet:
    'Could not get a location fix. If you are indoors, step outside for a moment — or turn on “Improve location accuracy” in Android’s Location settings.',
  stillFindingYou: 'Still finding your location…',
  routeFromGate: 'Route from the main gate',
  routedFromGate: 'Routed from the main gate, not from you — your location was unavailable.',

  // Map recovery
  mapBlankTitle: 'The map could not be drawn',
  mapBlankBody: 'Removing the downloaded map usually fixes this. Tap to remove it.',
  removeDownloadedMap: 'Remove downloaded map',
  downloadedMapRemoved: 'Downloaded map removed — reopen the Map tab.',

  // Building details
  facilities: 'Facilities',
  departments: 'Departments',
  inCharge: 'In charge',
  email: 'Email',
  website: 'Website',
  landmark: 'Landmark',
  nearestGate: 'Nearest gate',
  entry: 'Entry',
  entryOpen: 'Open to visitors',
  entryPermission: 'Permission needed',
  entryResidents: 'Residents only',
  closedOn: 'Closed on',
  floorGuide: 'Floor guide',
  established: 'Established',
  alsoKnownAs: 'Also known as',

  // Plan my visit
  actionPlan: 'Plan visit',
  planTitle: 'Plan my visit',
  planIntro: 'Say how long you have and what you enjoy. The app picks the places and the order — only ones that are open when you get there.',
  planTimeLabel: 'Time you have',
  planTime30: '30 min',
  planTime60: '1 hour',
  planTime120: '2 hours',
  planTime240: 'Half a day',
  planInterestsLabel: 'What you enjoy',
  interestSpiritual: 'Spiritual',
  interestLearning: 'Learning',
  interestNature: 'Nature',
  interestPhoto: 'Photo spots',
  interestCampus: 'Campus life',
  planStartLabel: 'Starting from',
  planStartHere: 'Where I am',
  planStartCentre: 'Campus centre',
  planStepFreeBody: 'Avoids stairs on the paths the campus has mapped.',
  planSummary: '{count} places · about {minutes} min · {distance} on foot',
  planSummaryOne: '1 place · about {minutes} min · {distance} on foot',
  planFinishes: 'Done by about {time}',
  planOptimal: 'The best order possible for your time.',
  planGood: 'A good order for your time.',
  planArrive: 'Arrive {time}',
  planStopMeta: '{walk} min walk · {stay} min here',
  planStopWait: 'Opens {time} — {minutes} min wait',
  planStopCloses: 'Closes {time}',
  planEmptyTitle: 'Nothing fits this time',
  planEmptyBody: 'Everything you chose is closed now or too far for the time you have. Try more time, or another interest.',
  planNoInterest: 'Choose at least one thing you enjoy.',
  planLeftOutTitle: 'Left out this time',
  planReasonClosedToday: 'Closed today',
  planReasonHours: 'Not open during your walk',
  planReasonTime: 'Needs more time',
  planStart: 'Start walking',
  planWalkTo: 'Walk to {name}',
  planNextStop: 'Stop {n} of {total}',
  planEnd: 'End this walk',
  planFinished: 'That was the last stop. Thank you for visiting DSVV.',
  planMoreBody: 'A walk planned around your time.',

  // Help & safety
  actionHelp: 'Help',
  helpTitle: 'Help & safety',
  helpMoreBody: 'Where you are, who to call, the nearest water and toilets.',
  helpWhereTitle: 'Where you are',
  helpLocating: 'Finding where you are…',
  helpLocationOff: 'Turn on location to see where you are and what is nearest.',
  helpTurnOnLocation: 'Turn on location',
  helpAt: 'At {name}',
  helpNear: 'Near {name}',
  helpOffset: '{distance} {direction} of it',
  helpAccuracy: 'Accurate to about {metres} m',
  helpOffCampus: 'You’re {distance} from the campus',
  helpShareLocation: 'Send my location',
  helpShareNear: 'I’m on the DSVV campus, near {name}. My location: {link}',
  helpShareBare: 'I’m here. My location: {link}',
  helpShowOnMap: 'Show on map',
  helpFindTitle: 'Find your way',
  helpWalk: 'Walk',
  kindGate: 'Gate',
  kindHelpDesk: 'Help desk',
  kindSecurity: 'Security',
  helpCallTitle: 'Call for help',
  helpOnCampus: 'On campus',
  helpNational: 'Anywhere in India',
  help112: 'Emergency — police, fire, ambulance',
  help108: 'Ambulance',
  help1091: 'Women helpline',
  helpCallA11y: 'Call {name}, {phone}',
  helpCallFailed: 'This phone could not start a call.',
  helpEssentialsTitle: 'Nearest essentials',
  helpNoneListed: 'None listed on campus yet.',
  helpInBuilding: 'Inside the building',
  helpDistanceHint: 'Turn on location to sort these by distance.',

  // Navigation: shade, rain, guidance, shared walks, indoors
  shadeRouteOption: 'Shadier route',
  shadeRouteDetail: '{extra} min longer · {shade}% in shade',
  shadeRouteSame: 'About the same time · {shade}% in shade',
  temperatureNow: '{degrees}°C now',
  dryRouteCovered: 'Raining — this route keeps to covered walkways where it can.',
  dryRouteUnpaved: 'Raining — this route avoids the unpaved path.',
  guidanceClockLine: 'At your {hour} o’clock · about {steps} steps',
  guidanceFind: 'Find the way',
  guidanceFindHint: 'Hold the phone flat and turn slowly. It buzzes faster as you face the way to walk.',
  guidanceThisWay: 'This way',
  guidanceBeacon: 'Sound beacon',
  guidanceBeaconHint: 'Use headphones. A tick comes from the way to walk, and a chime sounds when you face it.',
  shareWalkTitle: 'Help map the campus',
  shareWalkBody: 'Share the shape of your walks so staff can add paths nobody has mapped. The first and last 100 m are always cut off, and nothing else about you is sent.',
  shareWalkYes: 'Share my walks',
  shareWalkNo: 'Not now',
  shareWalkThanks: 'Thank you — this walk will help map the campus.',
  continueInside: 'Continue inside to {room}',

  // Map: 3D and shadows
  map3dOn: 'Show the campus in 3D',
  map3dOff: 'Show the flat map',
  shadowsAt: 'Shadows at {time}',
  shadowNow: 'Now',
  sunDown: 'The sun is down — no shadows now.',
  noOutlines: 'No building outlines yet. Staff can add them on the dashboard.',
  heightsEstimated: 'Heights estimated from floor counts where none was measured.',

  // Photo spots
  bestLightTitle: 'Best light today',
  lightBehind: 'sun behind you',
  lightFacing: 'sun in the view — silhouettes',
  lightSide: 'light from the side',
  goldenHour: 'golden hour',

  // Learning
  nextPlacesTitle: 'Visitors often go next',
  nextPlaceShare: '{percent}% of visitors went here next',
  planLearned: 'Visit times learned from real visits.',
  planPace: 'Walking times at your own pace: {speed} km/h.',

  // Inside a building
  insideTitle: 'Inside this building',
  insideBody: 'Find a room and get directions to its door.',
  insideRooms: '{count} rooms and offices mapped',
  openIndoorMap: 'Find a room',
  roomsTitle: 'Rooms and offices',
  indoorTitle: 'Inside {name}',
  indoorNoMap: 'This building has no indoor map yet. Staff can add floor plans on the dashboard.',
  indoorSearch: 'Search rooms and offices…',
  indoorNoMatch: 'No room by that name.',
  floorGround: 'Ground floor',
  floorNumber: 'Floor {n}',
  floorBasement: 'Basement {n}',
  indoorKindRoom: 'Room',
  indoorKindOffice: 'Office',
  indoorKindLab: 'Lab',
  indoorKindClassroom: 'Classroom',
  indoorKindHall: 'Hall',
  indoorKindLibrary: 'Library',
  indoorKindToilet: 'Toilets',
  indoorKindWater: 'Drinking water',
  indoorKindEntrance: 'Entrance',
  indoorKindStairs: 'Stairs',
  indoorKindLift: 'Lift',
  indoorKindRamp: 'Ramp',
  indoorFrom: 'From {entrance}',
  indoorWalkFirst: 'Walk to the entrance',
  indoorStart: 'I’m at the entrance',
  indoorLegWalk: 'Walk about {distance} along the corridor',
  indoorChangeUp: 'Take the {via} up to {floor}',
  indoorChangeDown: 'Take the {via} down to {floor}',
  indoorViaStairs: 'stairs',
  indoorViaLift: 'lift',
  indoorViaRamp: 'ramp',
  indoorArrive: '{name} is here',
  indoorOnFloor: 'You are on {floor}',
  indoorFloorAuto: 'Floor read from the air-pressure sensor',
  indoorImOn: 'I’m on {floor}',
  indoorToGo: 'About {distance} to go on this floor',
  indoorNext: 'Next',
  indoorDone: 'You’ve arrived',
  indoorNoRoute: 'No way to this room has been mapped yet.',
  indoorNoStepFree: 'No step-free way to this room has been mapped.',
  indoorNoEntrance: 'No entrance is marked on this building’s plan yet.',

  // What's around me
  aroundTitle: 'What’s around me',
  aroundMoreBody: 'Point your phone to hear what lies that way.',
  aroundIntro: 'Hold the phone flat and point it around you. The place it points at is read out, with how far it is and which way.',
  aroundPointing: 'Pointing at',
  aroundNothing: 'Nothing mapped that way within 300 m.',
  aroundAt: '{name}, {distance}, at your {hour} o’clock',
  aroundAllTitle: 'Everything within 300 m',
  aroundNeedsLocation: 'Turn on location to hear what is around you.',
  aroundNoCompass: 'The compass is not responding. Move the phone in a figure of eight to wake it.',
  aroundSpeak: 'Read out',

  // Group mode
  groupTitle: 'Group mode',
  groupMoreBody: 'See your family or group on the map, and meet up in the fairest place.',
  groupIntro: 'Families and groups get separated on a big campus. Start a group, share its code, and everyone sees each other on the map. Positions are never stored, and sharing ends by itself after 3 hours.',
  groupYourName: 'Your name',
  groupNamePlaceholder: 'As your group knows you',
  groupNeedName: 'Enter your name first.',
  groupNeedStepFree: 'I need step-free routes',
  groupStart: 'Start a group',
  groupJoinTitle: 'Join a group',
  groupCodePlaceholder: 'Group code',
  groupJoin: 'Join',
  groupScan: 'Scan their code',
  groupBadCode: 'That is not a group code. Codes are 8 letters and numbers.',
  groupNeedLocation: 'Group mode needs your location to show you to your group.',
  groupCodeLabel: 'Group code',
  groupShare: 'Share code',
  groupShareMessage: 'Join my group on DSVV GPS: open the app, go to More → Group mode, and enter {code}.',
  groupShowQr: 'Show QR code',
  groupHideQr: 'Hide QR code',
  groupQrHint: 'Let them scan this with DSVV GPS → Scan.',
  groupMembersTitle: 'In this group',
  groupYou: 'You',
  groupAlone: 'No one else yet. Share the code with your group.',
  groupAway: '{distance} away',
  groupSeenAgo: 'last seen {minutes} min ago',
  groupApart: '{name} is {distance} away',
  groupStepFreeTag: 'step-free',
  groupRegroup: 'Regroup',
  groupRegroupBody: 'Finds the place that keeps everyone’s walk shortest.',
  groupMeetAt: 'Meet at {place}',
  groupMeetDetail: 'No one walks more than about {minutes} min.',
  groupMeetBy: 'Called by {name}',
  groupTakeMeThere: 'Take me there',
  groupNoMeetingPlace: 'Nobody’s position is known yet.',
  groupBackground: 'Keep sharing when the screen is off',
  groupBackgroundBody: 'Android shows a notification while this is on. Allow location “all the time” when asked.',
  groupBackgroundDenied: 'Location “all the time” was not allowed, so sharing pauses while the screen is off.',
  groupNotifyTitle: 'Sharing your location with your group',
  groupNotifyBody: 'Stops by itself at {time}.',
  groupEnds: 'Sharing ends at {time}',
  groupLeave: 'Leave group',
  groupConnecting: 'Connecting…',
  groupOffline: 'No connection — showing where everyone was last seen.',

  // Settings
  guidanceTitle: 'Guidance without looking',
  guidanceMoreBody: 'Clock-face directions in steps, a vibration compass and a sound beacon.',
  shareWalksTitle: 'Share my walks',
  shareWalksMoreBody: 'Helps staff map paths nobody has drawn. The start and end of every walk are never sent.',
  paceTitle: 'Your walking pace',
  paceLearned: '{speed} km/h, learned from {minutes} min of guided walking',
  paceDefault: 'The standard 4.9 km/h, until you walk with directions.',
  paceReset: 'Reset',

  // Facilities. The keys these belong to live in lib/building-details.
  facilityDrinkingWater: 'Drinking water',
  facilityToilets: 'Toilets',
  facilityLift: 'Lift',
  facilityRamp: 'Wheelchair ramp',
  facilityParking: 'Parking',
  facilityWifi: 'Wi-Fi',
  facilityCanteen: 'Canteen',
  facilityAtm: 'ATM',
  facilityMedical: 'Medical room',
  facilityLibrary: 'Library',

  // Weekdays, for the days a building is shut
  dayMon: 'Monday',
  dayTue: 'Tuesday',
  dayWed: 'Wednesday',
  dayThu: 'Thursday',
  dayFri: 'Friday',
  daySat: 'Saturday',
  daySun: 'Sunday',
} as const

export type StrKey = keyof typeof en

const hi: Record<StrKey, string> = {
  tabSaved: 'सहेजे गए',
  tabMore: 'और',
  discoveryGreeting: 'नमस्ते। अपनेपन का अनुभव करें।',
  discoveryTitle: 'अपनी राह खोजें।\nअपने परिसर में।',
  discoveryBody: 'DSVV के स्थानों, कहानियों\nऔर संस्कृति को जानें।',
  heroShowSlide: '{name} दिखाएँ',
  heroPlaceBody: 'इसकी कहानी, तस्वीरें और वहाँ तक का रास्ता।',
  worthDiscovering: 'देखने योग्य स्थान',
  placesEyebrow: 'हर मंज़िल, आपकी पहुँच में',
  placesTitle: 'अपना अगला पड़ाव खोजें।',
  placesSubtitle: 'एक कक्षा, एक शांत कोना, एक नई खोज।',
  searchPlaces: 'भवन और स्थान खोजें…',
  savedEyebrow: 'आपका अपना संग्रह',
  savedTitle: 'आपके सहेजे हुए स्थान।',
  savedSubtitle: 'अपने पसंदीदा स्थानों को पास रखें।',
  savedEmptyTitle: 'अपना परिसर, अपना संग्रह।',
  savedEmptyBody: 'अपना संग्रह बनाने के लिए किसी स्थान के बुकमार्क पर टैप करें।',
  searchSaved: 'सहेजे हुए स्थान खोजें…',
  savePlace: '{name} सहेजें',
  unsavePlace: '{name} को सहेजे स्थानों से हटाएँ',
  saveFailed: 'बदलाव सहेजा नहीं जा सका। कृपया फिर से कोशिश करें।',
  savedLoadFailed: 'सहेजे हुए स्थान नहीं खुल सके। कृपया ऐप फिर से खोलें।',
  sortPlaces: 'स्थान क्रमबद्ध करें',
  sortName: 'नाम के अनुसार',
  sortFeatured: 'चुनिंदा',
  sortNearest: 'सबसे नज़दीक',
  moreEyebrow: 'आपके लिए, सोच-समझकर',
  moreTitle: 'आपका परिसर साथी।',
  moreWelcome: 'DSVV में आपका स्वागत है।',
  moreWelcomeBody: 'स्वतंत्र होकर घूमें। खाते की ज़रूरत नहीं।',
  yourExperience: 'आपका अनुभव',
  readyForVisit: 'भ्रमण की तैयारी',
  pearlAppearance: 'मोती और सुनहरा',
  obsidianAppearance: 'चारकोल और सुनहरा',
  guideStory: 'परिसर की कहानी सुनें।',
  guideStoryBody: 'स्थान चुनें और उसकी ऑडियो गाइड सुनें',
  scanCampusSign: 'परिसर का संकेत स्कैन करें',
  scanCampusSignBody: 'क्यूआर कोड से किसी स्थान को जानें',
  campusCollection: 'परिसर का संग्रह',
  personalAudio: 'आपकी अपनी ऑडियो गाइड',
  hearStory: 'स्थान की कहानी सुनें',

  universityName: 'देव संस्कृति\nविश्वविद्यालय',
  campusLocation: 'हरिद्वार, भारत',
  campusUniversity: 'देव संस्कृति विश्वविद्यालय',
  campusExplore: 'परिसर की सैर करें',
  campusOfflineTitle: 'परिसर का नक्शा साथ रखें',
  campusOfflineBody: 'निकलने से पहले नक्शा सहेज लें',
  campusExploreTitle: 'हर ओर कुछ खास।',
  campusExploreBody: 'मंदिरों, उद्यानों और परिसर की धरोहर को जानें।',
  // Tabs
  tabHome: 'खोजें',
  tabMap: 'नक्शा',
  tabBuildings: 'स्थान',
  tabTourist: 'घूमें',

  // Home
  goodMorning: 'सुप्रभात',
  goodAfternoon: 'नमस्कार',
  goodEvening: 'शुभ संध्या',
  university: 'देव संस्कृति विश्वविद्यालय · हरिद्वार',
  searchHome: 'कोई भवन या मंदिर खोजें…',
  awayTapWalk: '{distance} दूर · चलने के लिए टैप करें',
  actionMap: 'परिसर का नक्शा',
  actionTourist: 'पर्यटन मार्ग',
  actionTour: '360° परिसर भ्रमण',
  actionTourBody: 'कहीं से भी चारों ओर देखें',
  actionTourOffline: 'इंटरनेट आवश्यक है',
  tourFailed: '360° भ्रमण नहीं खुल सका।',
  startExploring: 'खोज शुरू करें',
  seeAll: 'सभी देखें',
  placeOne: '1 स्थान',
  placeMany: '{n} स्थान',
  homeEmpty: 'एडमिन डैशबोर्ड में जोड़े जाते ही स्थान यहाँ दिखाई देंगे।',
  onCampusPlace: 'परिसर में',

  // Categories
  catAll: 'सभी',
  catAcademic: 'शैक्षणिक',
  catHostel: 'छात्रावास',
  catTemple: 'मंदिर',
  catTemples: 'मंदिर',
  catAdmin: 'प्रशासन',
  catSports: 'खेल',
  catFacility: 'सुविधा',
  catHeritage: 'धरोहर',
  catGarden: 'उद्यान',
  catResearch: 'अनुसंधान',
  catPhoto: 'फ़ोटो',

  // Map
  searchBuilding: 'कोई भवन खोजें…',
  loadingCampus: 'परिसर लोड हो रहा है…',
  nothingMatchesFilter: 'इस फ़िल्टर में कुछ नहीं मिला।',
  tapToRetry: 'पुनः प्रयास के लिए टैप करें।',
  filterTourist: 'पर्यटन',
  filterPhoto: 'फ़ोटो',
  wholeCampus: 'पूरा परिसर',

  // Place sheet
  kindBuilding: 'परिसर भवन',
  kindSpot: 'धरोहर स्थल',
  kindPhoto: 'फ़ोटो स्थल',
  minWalkDistance: '{mins} मिनट पैदल · {distance}',
  details: 'विवरण',
  navigate: 'रास्ता दिखाएँ',
  aboutPlace: 'इस स्थान के बारे में',
  routeShown: ' · मार्ग नक्शे पर है',

  // Buildings list
  loading: 'लोड हो रहा है…',
  nothingMatches: 'कुछ नहीं मिला',
  tryDifferentSearch: 'कोई और खोज आज़माएँ, या दूसरी श्रेणी चुनें।',
  distanceAway: '{distance} दूर',
  placeWord: 'स्थान',

  // Tourist list
  nSpotsNearYou: 'आपके पास {n} स्थल',
  oneSpotNearYou: 'आपके पास 1 स्थल',
  nHeritageOnCampus: 'परिसर में {n} धरोहर स्थल',
  oneHeritageOnCampus: 'परिसर में 1 धरोहर स्थल',
  nothingPublished: 'अभी कुछ प्रकाशित नहीं',
  spotsAppear: 'एडमिन डैशबोर्ड में जोड़े जाते ही मंदिर और धरोहर स्थल यहाँ दिखाई देंगे।',
  noPhotosBadge: 'फ़ोटो वर्जित',

  // Offline screen
  offlineUse: 'ऑफ़लाइन उपयोग',
  offlineLede:
    'परिसर में कहीं-कहीं सिग्नल कमज़ोर है। जो कुछ आपने खोला है वह इस फ़ोन पर सहेजा जा चुका है; नक्शा भी डाउनलोड कर लें तो ऐप बिना कनेक्शन के भी पूरा चलता है।',
  campusMapCard: 'परिसर का नक्शा',
  mapDownloaded: 'डाउनलोड हो गया — नक्शा बिना कनेक्शन चलेगा।',
  mapDownloadHint: 'लगभग 10–30 MB। निकलने से पहले वाई-फ़ाई पर कर लें।',
  downloadCampusMap: 'परिसर का नक्शा डाउनलोड करें',
  noPlacesToCover: 'अभी कोई स्थान नहीं',
  downloadingPct: 'डाउनलोड हो रहा है… {pct}%',
  savedOnPhone: 'इस फ़ोन पर सहेजा गया',
  remove: 'हटाएँ',
  savedInfo: 'सहेजी गई जानकारी',
  savedItems: '{n} सहेजे आइटम, {size}। फ़ोटो सिस्टम द्वारा अलग सहेजी जाती हैं।',
  nothingSavedYet: 'अभी कुछ सहेजा नहीं गया। नक्शा देखने और स्थान खोलने पर वे यहाँ सहेजे जाते हैं।',
  clearSaved: 'सहेजी गई जानकारी हटाएँ',
  downloadFailed: 'नक्शा डाउनलोड नहीं हो सका।',
  satelliteNeedsNet: 'सैटेलाइट दृश्य के लिए कनेक्शन आवश्यक है।',

  // Detail screens
  about: 'परिचय',
  gallery: 'गैलरी',
  lookAround: '360° में देखें',
  hours: 'समय',
  floors: 'मंज़िलें',
  capacity: 'क्षमता',
  contact: 'संपर्क',
  categoryLabel: 'श्रेणी',
  stepFree: 'सीढ़ी-रहित',
  openTill: 'खुला है · {time} तक',
  closedOpens: 'बंद है · {time} पर खुलेगा',
  floorOne: '1 मंज़िल',
  floorMany: '{n} मंज़िलें',
  readMore: 'और पढ़ें',
  showLess: 'कम दिखाएँ',
  distMins: '{distance} · ~{mins} मिनट',
  buildingTitle: 'भवन',
  touristSpotTitle: 'पर्यटन स्थल',
  notFound: 'नहीं मिला',
  notFoundBody: 'यह क्यूआर कोड ऐसी जगह का है जो अब प्रकाशित नहीं है। साइनबोर्ड पुराना हो सकता है।',
  couldNotLoad: 'यह स्थान लोड नहीं हो सका',
  spiritualSignificance: 'आध्यात्मिक महत्व',
  visiting: 'दर्शन-जानकारी',
  bestTime: 'उत्तम समय',
  period: 'काल',
  dressCode: 'वस्त्र संहिता',
  photography: 'फ़ोटोग्राफ़ी',
  allowed: 'अनुमति है',
  notPermitted: 'अनुमति नहीं',
  photosAllowed: 'फ़ोटो की अनुमति',
  noPhotography: 'फ़ोटोग्राफ़ी वर्जित',
  bestPrefix: 'उत्तम: {time}',
  shareMessage: '{name} — देसंविवि परिसर में DSVV GPS ऐप से खोजें: {link}',

  // Audio guide
  playingAudioGuide: 'ऑडियो गाइड चल रही है',
  inLanguage: '{lang} में',
  autoPlayArrival: 'पहुँचने पर स्वतः चलाएँ',
  noVoiceInstalled:
    'इस फ़ोन में {lang} की आवाज़ नहीं है, इसलिए यह दूसरे लहजे में पढ़ेगा। सेटिंग्स → भाषाएँ → टेक्स्ट-टू-स्पीच में जोड़ें।',

  // Photo gallery
  noPhotosYet: 'इस स्थान की अभी कोई फ़ोटो नहीं।',
  nOfM: '{m} में से {n}',

  // Navigate
  planningWalk: 'आपका मार्ग बन रहा है…',
  youHaveArrived: 'आप पहुँच गए',
  isRightHere: '{name} यहीं है।',
  done: 'पूर्ण',
  tryAgain: 'पुनः प्रयास',
  anyRoute: 'कोई भी मार्ग',
  stepFreeRoute: 'सीढ़ी-रहित मार्ग',
  start: 'चलें',
  compass: 'कम्पास',
  followingCampusPaths: 'देसंविवि परिसर के रास्तों पर',
  leftRouteReplanning: 'आप मार्ग से हट गए — नया मार्ग बन रहा है…',
  weakGps: 'GPS सिग्नल कमज़ोर है — दिशाएँ धीमी हो सकती हैं। भवनों से दूर हटें।',
  then: 'फिर',
  arriveAt: '{time} · {clock} तक पहुँचेंगे',
  minWalk: '{n} मिनट पैदल',
  lessThanMinute: 'एक मिनट से कम',
  roadsNotice:
    'यह मार्ग सड़कों से होकर जाता है। परिसर की पगडंडियाँ नक्शे के डेटा में नहीं हैं, इसलिए सीधी पैदल दूरी कम है — कम्पास गाइड बेहतर रहेगा।',
  noStepFreeRoute:
    'इस स्थान तक सीढ़ी-रहित मार्ग अभी नहीं जोड़ा गया है। सामान्य मार्ग देखने के लिए सीढ़ी-रहित बंद करें।',
  locationNeeded: 'आपकी जगह से मार्ग बनाने के लिए लोकेशन की अनुमति चाहिए।',
  couldNotPlan: 'मार्ग नहीं बन सका।',
  yourDestination: 'आपका गंतव्य',

  // Onboarding
  obNavigateTitle: 'राह आसान',
  obNavigateBody:
    'देसंविवि के 93 एकड़ परिसर में कोई भी भवन पलों में खोजें, और कदम-दर-कदम वहाँ तक पहुँचें।',
  obListenTitle: 'चलते-चलते सुनें',
  obListenBody:
    'हर स्थान की ऑडियो गाइड अंग्रेज़ी और हिंदी में — पहुँचते ही अपने आप शुरू।',
  obScanTitle: 'कोई भी साइनबोर्ड स्कैन करें',
  obScanBody: 'परिसर के साइनबोर्ड पर बने क्यूआर कोड पर कैमरा रखें और वह स्थान तुरंत खुल जाए।',
  skip: 'छोड़ें',
  next: 'आगे',
  getStarted: 'शुरू करें',

  // About
  aboutApp: 'ऐप के बारे में',
  aboutLede:
    '93 एकड़ परिसर की गाइड: कोई भी भवन खोजें, उसकी कहानी तीन भाषाओं में सुनें, और बिना रास्ता पूछे वहाँ पहुँचें।',
  whatYouCanDo: 'आप क्या कर सकते हैं',
  featFindTitle: 'कोई भी स्थान खोजें',
  featFindBody: 'हर भवन और धरोहर स्थल, नक्शे पर रंगों में या निकटता के क्रम में।',
  featWalkTitle: 'पैदल पहुँचें',
  featWalkBody: 'नक्शे पर मार्ग, या कैमरे पर दिशा दिखाता तीर।',
  featListenTitle: 'चलते-चलते सुनें',
  featListenBody: 'अंग्रेज़ी और हिंदी में ऑडियो गाइड, आपके फ़ोन पर।',
  settings: 'सेटिंग्स',
  appearance: 'रूप',
  appearanceHint: 'ऑटो आपके फ़ोन के साथ चलता है, और सूर्यास्त पर उसी के साथ बदलता है।',
  language: 'भाषा',
  languageHint: 'पूरा ऐप अंग्रेज़ी या हिंदी में। ऑडियो गाइड भी साथ बदलती है।',
  offlineLinkTitle: 'ऑफ़लाइन उपयोग',
  offlineLinkBody: 'निकलने से पहले परिसर का नक्शा डाउनलोड करें',
  privacyNote:
    'यह ऐप आपकी पहचान बताने वाला कुछ भी एकत्र नहीं करता। गेट चेक-इन, खोली या पहुँची गई जगहें, निर्देशित सैर में पार किए गए चौराहे और इस्तेमाल हुए रास्ते गुमनाम रूप से गिने जाते हैं — न नाम, न खाता, न डिवाइस पहचान। रास्ते का आकार तभी भेजा जाता है जब आप "मेरे रास्ते साझा करें" चालू करें, और उसके शुरू व अंत के 100 मीटर हटा दिए जाते हैं। समूह मोड स्थिति को समूह के फ़ोनों के बीच पहुँचाता है और उनमें से कुछ भी सहेजता नहीं।',

  // Offline toast / notice
  offlineToast: 'ऑफ़लाइन — सहेजा गया डेटा उपयोग में',
  backOnline: 'फिर से ऑनलाइन',
  offlineShowing: 'ऑफ़लाइन — {age} की सहेजी जानकारी दिख रही है।',
  savedEarlier: 'पहले',
  savedJustNow: 'अभी-अभी',
  savedMinutesAgo: '{n} मिनट पहले',
  savedHoursAgo: '{n} घंटे पहले',
  savedDaysAgo: '{n} दिन पहले',

  // Scan
  scanTitle: 'क्यूआर कोड स्कैन करें',
  scanHint: 'कैमरे को परिसर के साइनबोर्ड पर बने कोड पर रखें',
  scanRejected: 'यह DSVV GPS का कोड नहीं है। केसरिया-नीले साइनबोर्ड को खोजें।',
  torchOn: 'टॉर्च',
  torchOff: 'टॉर्च बंद',
  cameraNeeded: 'कैमरे की अनुमति चाहिए',
  cameraScanBody:
    'परिसर के साइनबोर्ड पर क्यूआर कोड बना है। उसे स्कैन करते ही वह स्थान फ़ोटो और ऑडियो गाइड के साथ खुल जाता है।',
  allowCamera: 'कैमरा चालू करें',
  openSettings: 'सेटिंग्स खोलें',
  cameraBlockedHint: 'कैमरे की अनुमति पहले मना की गई थी, इसे एंड्रॉइड सेटिंग्स में फिर चालू करना होगा।',

  // Compass (AR) guide
  arTitle: 'राह दिखाएँ',
  arCameraBody: 'गाइड कैमरे के दृश्य पर {name} की ओर तीर दिखाती है।',
  arLocationOff:
    'लोकेशन बंद है, इसलिए तीर दिशा नहीं दिखा सकता। एंड्रॉइड सेटिंग्स में इसे चालू कर यह स्क्रीन फिर खोलें।',
  arFinding:
    'आपकी स्थिति खोजी जा रही है — भीतर हों तो बाहर आएँ, और कम्पास साधने के लिए फ़ोन को अंग्रेज़ी के 8 के आकार में घुमाएँ।',
  arArrivedAt: 'आप {name} पहुँच गए।',
  arHead: '{time} · {dir} की ओर',
  arAccuracy: 'स्थिति लगभग {n} मीटर तक सटीक है — पेड़ों या भवनों के बीच तीर डगमगा सकता है।',
  dirN: 'उत्तर',
  dirNE: 'उत्तर-पूर्व',
  dirE: 'पूर्व',
  dirSE: 'दक्षिण-पूर्व',
  dirS: 'दक्षिण',
  dirSW: 'दक्षिण-पश्चिम',
  dirW: 'पश्चिम',
  dirNW: 'उत्तर-पश्चिम',

  // Gate check-in
  checkinTitle: 'स्वागत है',
  checkingIn: 'चेक-इन हो रहा है…',
  checkinWelcome: 'देव संस्कृति विश्वविद्यालय में आपका स्वागत है',
  checkinAlready: 'आपका चेक-इन पहले ही हो चुका है',
  checkinCounted:
    'आपकी यात्रा गुमनाम रूप से गिनी गई है — न नाम, न फ़ोन नंबर, न कोई पहचान।',
  checkinRepeat: 'आपका आगमन कुछ ही समय पहले गिना गया था, इसलिए यह स्कैन दोबारा नहीं गिना गया।',
  checkinFailed: 'चेक-इन नहीं हो सका',
  checkinFailedBody: '{message} आप नक्शा और ऑडियो गाइड फिर भी उपयोग कर सकते हैं।',
  checkinUnreachable: 'परिसर सेवा तक पहुँच नहीं हो सकी।',
  checkinBusy: 'परिसर सेवा अभी व्यस्त है।',
  exploreCampus: 'परिसर देखें',

  nothingSavedOffline: 'कोई कनेक्शन नहीं, और इस फ़ोन पर अभी कुछ सहेजा नहीं गया है।',

  // 360° panorama
  dragToLookAround: 'चारों ओर देखने के लिए खींचें',

  noFixYet:
    'लोकेशन नहीं मिल सकी। यदि आप भवन के भीतर हैं तो कुछ देर बाहर आएँ — या एंड्रॉइड की लोकेशन सेटिंग्स में “लोकेशन सटीकता बढ़ाएँ” चालू करें।',
  stillFindingYou: 'आपकी लोकेशन खोजी जा रही है…',
  routeFromGate: 'मुख्य द्वार से मार्ग',
  routedFromGate: 'यह मार्ग आपसे नहीं, मुख्य द्वार से है — आपकी लोकेशन उपलब्ध नहीं थी।',

  // Map recovery
  mapBlankTitle: 'नक्शा नहीं बन सका',
  mapBlankBody: 'डाउनलोड किया गया नक्शा हटाने से यह प्रायः ठीक हो जाता है। हटाने के लिए टैप करें।',
  removeDownloadedMap: 'डाउनलोड किया नक्शा हटाएँ',
  downloadedMapRemoved: 'डाउनलोड किया नक्शा हटा दिया गया — नक्शा टैब फिर खोलें।',

  // Building details
  facilities: 'सुविधाएँ',
  departments: 'विभाग',
  inCharge: 'प्रभारी',
  email: 'ईमेल',
  website: 'वेबसाइट',
  landmark: 'पहचान चिह्न',
  nearestGate: 'निकटतम द्वार',
  entry: 'प्रवेश',
  entryOpen: 'आगंतुकों के लिए खुला',
  entryPermission: 'अनुमति आवश्यक',
  entryResidents: 'केवल निवासियों के लिए',
  closedOn: 'बंद रहता है',
  floorGuide: 'तल निर्देशिका',
  established: 'स्थापना',
  alsoKnownAs: 'अन्य नाम',

  // Plan my visit
  actionPlan: 'यात्रा योजना',
  planTitle: 'मेरी यात्रा की योजना',
  planIntro: 'बताइए आपके पास कितना समय है और आपको क्या पसंद है। ऐप स्थान और उनका क्रम चुनता है — केवल वे जो आपके पहुँचने पर खुले हों।',
  planTimeLabel: 'आपके पास समय',
  planTime30: '30 मिनट',
  planTime60: '1 घंटा',
  planTime120: '2 घंटे',
  planTime240: 'आधा दिन',
  planInterestsLabel: 'आपकी रुचि',
  interestSpiritual: 'आध्यात्मिक',
  interestLearning: 'शिक्षा',
  interestNature: 'प्रकृति',
  interestPhoto: 'फ़ोटो स्थल',
  interestCampus: 'परिसर जीवन',
  planStartLabel: 'शुरुआत',
  planStartHere: 'जहाँ मैं हूँ',
  planStartCentre: 'परिसर केंद्र',
  planStepFreeBody: 'परिसर के दर्ज रास्तों पर सीढ़ियों से बचाता है।',
  planSummary: '{count} स्थान · लगभग {minutes} मिनट · {distance} पैदल',
  planSummaryOne: '1 स्थान · लगभग {minutes} मिनट · {distance} पैदल',
  planFinishes: 'लगभग {time} तक पूरा',
  planOptimal: 'आपके समय के लिए सबसे अच्छा संभव क्रम।',
  planGood: 'आपके समय के लिए एक अच्छा क्रम।',
  planArrive: '{time} पहुँचें',
  planStopMeta: '{walk} मिनट पैदल · {stay} मिनट यहाँ',
  planStopWait: '{time} पर खुलेगा — {minutes} मिनट प्रतीक्षा',
  planStopCloses: '{time} पर बंद',
  planEmptyTitle: 'इस समय में कुछ नहीं समा रहा',
  planEmptyBody: 'आपके चुने सभी स्थान अभी बंद हैं या इस समय के लिए बहुत दूर हैं। अधिक समय या कोई और रुचि चुनकर देखें।',
  planNoInterest: 'कम से कम एक रुचि चुनें।',
  planLeftOutTitle: 'इस बार छूटे स्थान',
  planReasonClosedToday: 'आज बंद',
  planReasonHours: 'आपकी यात्रा के दौरान बंद',
  planReasonTime: 'और समय चाहिए',
  planStart: 'चलना शुरू करें',
  planWalkTo: '{name} तक चलें',
  planNextStop: 'पड़ाव {n} / {total}',
  planEnd: 'यह यात्रा समाप्त करें',
  planFinished: 'यह अंतिम पड़ाव था। DSVV आने के लिए धन्यवाद।',
  planMoreBody: 'आपके समय के अनुसार बनी पैदल यात्रा।',

  // Help & safety
  actionHelp: 'सहायता',
  helpTitle: 'सहायता और सुरक्षा',
  helpMoreBody: 'आप कहाँ हैं, किसे कॉल करें, निकटतम पानी और शौचालय।',
  helpWhereTitle: 'आप कहाँ हैं',
  helpLocating: 'आपकी जगह खोज रहे हैं…',
  helpLocationOff: 'आप कहाँ हैं और सबसे पास क्या है, यह देखने के लिए लोकेशन चालू करें।',
  helpTurnOnLocation: 'लोकेशन चालू करें',
  helpAt: '{name} पर',
  helpNear: '{name} के पास',
  helpOffset: 'उससे {distance} {direction} में',
  helpAccuracy: 'लगभग {metres} मीटर तक सटीक',
  helpOffCampus: 'आप परिसर से {distance} दूर हैं',
  helpShareLocation: 'मेरी लोकेशन भेजें',
  helpShareNear: 'मैं DSVV परिसर में {name} के पास हूँ। मेरी लोकेशन: {link}',
  helpShareBare: 'मैं यहाँ हूँ। मेरी लोकेशन: {link}',
  helpShowOnMap: 'नक्शे पर देखें',
  helpFindTitle: 'रास्ता खोजें',
  helpWalk: 'चलें',
  kindGate: 'द्वार',
  kindHelpDesk: 'सहायता केंद्र',
  kindSecurity: 'सुरक्षा',
  helpCallTitle: 'मदद के लिए कॉल करें',
  helpOnCampus: 'परिसर में',
  helpNational: 'पूरे भारत में',
  help112: 'आपातकाल — पुलिस, दमकल, एम्बुलेंस',
  help108: 'एम्बुलेंस',
  help1091: 'महिला हेल्पलाइन',
  helpCallA11y: '{name} को कॉल करें, {phone}',
  helpCallFailed: 'इस फ़ोन से कॉल शुरू नहीं हो सकी।',
  helpEssentialsTitle: 'निकटतम सुविधाएँ',
  helpNoneListed: 'परिसर में अभी कोई सूचीबद्ध नहीं।',
  helpInBuilding: 'भवन के अंदर',
  helpDistanceHint: 'इन्हें दूरी के क्रम में देखने के लिए लोकेशन चालू करें।',

  // Navigation: shade, rain, guidance, shared walks, indoors
  shadeRouteOption: 'छायादार रास्ता',
  shadeRouteDetail: '{extra} मिनट अधिक · {shade}% छाया में',
  shadeRouteSame: 'लगभग उतना ही समय · {shade}% छाया में',
  temperatureNow: 'अभी {degrees}°C',
  dryRouteCovered: 'बारिश हो रही है — यह रास्ता जहाँ तक हो सके ढके रास्तों से जाता है।',
  dryRouteUnpaved: 'बारिश हो रही है — यह रास्ता कच्चे रास्ते से बचाता है।',
  guidanceClockLine: 'आपकी {hour} बजे की दिशा में · लगभग {steps} कदम',
  guidanceFind: 'रास्ता खोजें',
  guidanceFindHint: 'फ़ोन सीधा पकड़ें और धीरे-धीरे घूमें। सही दिशा की ओर मुड़ते ही कंपन तेज़ होता जाता है।',
  guidanceThisWay: 'इसी ओर',
  guidanceBeacon: 'ध्वनि संकेत',
  guidanceBeaconHint: 'हेडफ़ोन लगाएँ। चलने की दिशा से टिक-टिक आती है, और उस ओर मुँह करने पर घंटी बजती है।',
  shareWalkTitle: 'कैंपस का नक्शा बेहतर बनाएँ',
  shareWalkBody: 'अपने रास्तों का आकार साझा करें ताकि स्टाफ़ वे रास्ते जोड़ सके जो अभी नक्शे में नहीं हैं। शुरू और अंत के 100 मीटर हमेशा हटा दिए जाते हैं, और आपके बारे में और कुछ नहीं भेजा जाता।',
  shareWalkYes: 'मेरे रास्ते साझा करें',
  shareWalkNo: 'अभी नहीं',
  shareWalkThanks: 'धन्यवाद — यह रास्ता कैंपस का नक्शा बनाने में मदद करेगा।',
  continueInside: '{room} तक अंदर चलें',

  // Map: 3D and shadows
  map3dOn: 'कैंपस 3D में दिखाएँ',
  map3dOff: 'सपाट नक्शा दिखाएँ',
  shadowsAt: '{time} पर छायाएँ',
  shadowNow: 'अभी',
  sunDown: 'सूरज ढल चुका है — अभी कोई छाया नहीं।',
  noOutlines: 'अभी भवनों की रूपरेखा नहीं जोड़ी गई है। स्टाफ़ इन्हें डैशबोर्ड पर जोड़ सकता है।',
  heightsEstimated: 'जहाँ ऊँचाई नापी नहीं गई, वहाँ मंज़िलों की संख्या से अनुमान लगाया गया है।',

  // Photo spots
  bestLightTitle: 'आज सबसे अच्छी रोशनी',
  lightBehind: 'सूरज आपके पीछे',
  lightFacing: 'सूरज दृश्य में — छायाकृति',
  lightSide: 'बगल से रोशनी',
  goldenHour: 'सुनहरा समय',

  // Learning
  nextPlacesTitle: 'यहाँ के बाद लोग अक्सर जाते हैं',
  nextPlaceShare: '{percent}% लोग इसके बाद यहाँ गए',
  planLearned: 'रुकने का समय असली यात्राओं से सीखा गया है।',
  planPace: 'पैदल समय आपकी अपनी गति से: {speed} किमी/घंटा।',

  // Inside a building
  insideTitle: 'भवन के अंदर',
  insideBody: 'कोई कमरा खोजें और उसके दरवाज़े तक रास्ता पाएँ।',
  insideRooms: '{count} कमरे और कार्यालय नक्शे पर',
  openIndoorMap: 'कमरा खोजें',
  roomsTitle: 'कमरे और कार्यालय',
  indoorTitle: '{name} के अंदर',
  indoorNoMap: 'इस भवन का अभी कोई अंदरूनी नक्शा नहीं है। स्टाफ़ डैशबोर्ड पर फ़्लोर प्लान जोड़ सकता है।',
  indoorSearch: 'कमरे और कार्यालय खोजें…',
  indoorNoMatch: 'इस नाम का कोई कमरा नहीं।',
  floorGround: 'भूतल',
  floorNumber: 'मंज़िल {n}',
  floorBasement: 'तहखाना {n}',
  indoorKindRoom: 'कमरा',
  indoorKindOffice: 'कार्यालय',
  indoorKindLab: 'प्रयोगशाला',
  indoorKindClassroom: 'कक्षा',
  indoorKindHall: 'हॉल',
  indoorKindLibrary: 'पुस्तकालय',
  indoorKindToilet: 'शौचालय',
  indoorKindWater: 'पीने का पानी',
  indoorKindEntrance: 'प्रवेश द्वार',
  indoorKindStairs: 'सीढ़ियाँ',
  indoorKindLift: 'लिफ़्ट',
  indoorKindRamp: 'रैंप',
  indoorFrom: '{entrance} से',
  indoorWalkFirst: 'प्रवेश द्वार तक चलें',
  indoorStart: 'मैं प्रवेश द्वार पर हूँ',
  indoorLegWalk: 'गलियारे में लगभग {distance} चलें',
  indoorChangeUp: '{via} से {floor} तक ऊपर जाएँ',
  indoorChangeDown: '{via} से {floor} तक नीचे जाएँ',
  indoorViaStairs: 'सीढ़ियों',
  indoorViaLift: 'लिफ़्ट',
  indoorViaRamp: 'रैंप',
  indoorArrive: '{name} यहाँ है',
  indoorOnFloor: 'आप {floor} पर हैं',
  indoorFloorAuto: 'मंज़िल वायु-दाब सेंसर से पढ़ी गई',
  indoorImOn: 'मैं {floor} पर हूँ',
  indoorToGo: 'इस मंज़िल पर लगभग {distance} बाकी',
  indoorNext: 'आगे',
  indoorDone: 'आप पहुँच गए',
  indoorNoRoute: 'इस कमरे तक का रास्ता अभी नक्शे में नहीं जोड़ा गया है।',
  indoorNoStepFree: 'इस कमरे तक सीढ़ी-रहित रास्ता नक्शे में नहीं है।',
  indoorNoEntrance: 'इस भवन के नक्शे पर अभी कोई प्रवेश द्वार नहीं है।',

  // What's around me
  aroundTitle: 'मेरे आसपास क्या है',
  aroundMoreBody: 'फ़ोन किसी दिशा में घुमाएँ और सुनें कि उधर क्या है।',
  aroundIntro: 'फ़ोन सीधा पकड़कर अपने चारों ओर घुमाएँ। फ़ोन जिस जगह की ओर होगा, उसका नाम, दूरी और दिशा बोलकर बताई जाएगी।',
  aroundPointing: 'इस ओर',
  aroundNothing: 'इस दिशा में 300 मीटर के भीतर नक्शे पर कुछ नहीं है।',
  aroundAt: '{name}, {distance}, आपकी {hour} बजे की दिशा में',
  aroundAllTitle: '300 मीटर के भीतर सब कुछ',
  aroundNeedsLocation: 'अपने आसपास के बारे में सुनने के लिए लोकेशन चालू करें।',
  aroundNoCompass: 'कम्पास जवाब नहीं दे रहा। उसे जगाने के लिए फ़ोन को 8 के आकार में घुमाएँ।',
  aroundSpeak: 'बोलकर बताएँ',

  // Group mode
  groupTitle: 'समूह मोड',
  groupMoreBody: 'अपने परिवार या समूह को नक्शे पर देखें, और सबसे सुविधाजनक जगह पर मिलें।',
  groupIntro: 'बड़े कैंपस में परिवार और समूह बिछड़ जाते हैं। एक समूह शुरू करें, उसका कोड साझा करें, और सब एक-दूसरे को नक्शे पर देख सकेंगे। स्थिति कभी सहेजी नहीं जाती, और 3 घंटे बाद साझा करना अपने आप बंद हो जाता है।',
  groupYourName: 'आपका नाम',
  groupNamePlaceholder: 'जैसे समूह आपको जानता है',
  groupNeedName: 'पहले अपना नाम लिखें।',
  groupNeedStepFree: 'मुझे सीढ़ी-रहित रास्ते चाहिए',
  groupStart: 'समूह शुरू करें',
  groupJoinTitle: 'समूह से जुड़ें',
  groupCodePlaceholder: 'समूह कोड',
  groupJoin: 'जुड़ें',
  groupScan: 'उनका कोड स्कैन करें',
  groupBadCode: 'यह समूह कोड नहीं है। कोड 8 अक्षरों और अंकों का होता है।',
  groupNeedLocation: 'आपको समूह को दिखाने के लिए समूह मोड को आपकी लोकेशन चाहिए।',
  groupCodeLabel: 'समूह कोड',
  groupShare: 'कोड साझा करें',
  groupShareMessage: 'DSVV GPS पर मेरे समूह से जुड़ें: ऐप खोलें, और → समूह मोड में जाएँ, और {code} डालें।',
  groupShowQr: 'QR कोड दिखाएँ',
  groupHideQr: 'QR कोड छिपाएँ',
  groupQrHint: 'उन्हें इसे DSVV GPS → स्कैन से स्कैन करने दें।',
  groupMembersTitle: 'इस समूह में',
  groupYou: 'आप',
  groupAlone: 'अभी और कोई नहीं। अपने समूह के साथ कोड साझा करें।',
  groupAway: '{distance} दूर',
  groupSeenAgo: '{minutes} मिनट पहले देखा गया',
  groupApart: '{name} {distance} दूर हैं',
  groupStepFreeTag: 'सीढ़ी-रहित',
  groupRegroup: 'फिर से मिलें',
  groupRegroupBody: 'वह जगह खोजता है जहाँ तक सबका पैदल रास्ता सबसे छोटा हो।',
  groupMeetAt: '{place} पर मिलें',
  groupMeetDetail: 'किसी को लगभग {minutes} मिनट से अधिक नहीं चलना होगा।',
  groupMeetBy: '{name} ने बुलाया',
  groupTakeMeThere: 'मुझे वहाँ ले चलें',
  groupNoMeetingPlace: 'अभी किसी की स्थिति पता नहीं है।',
  groupBackground: 'स्क्रीन बंद होने पर भी साझा करते रहें',
  groupBackgroundBody: 'यह चालू रहने पर Android एक सूचना दिखाता है। पूछे जाने पर लोकेशन को "हर समय" की अनुमति दें।',
  groupBackgroundDenied: 'लोकेशन को "हर समय" की अनुमति नहीं मिली, इसलिए स्क्रीन बंद होने पर साझा करना रुक जाता है।',
  groupNotifyTitle: 'आपकी लोकेशन आपके समूह के साथ साझा हो रही है',
  groupNotifyBody: '{time} पर अपने आप बंद हो जाएगा।',
  groupEnds: 'साझा करना {time} पर समाप्त होगा',
  groupLeave: 'समूह छोड़ें',
  groupConnecting: 'जुड़ रहा है…',
  groupOffline: 'कनेक्शन नहीं — सबकी आखिरी देखी गई जगह दिखाई जा रही है।',

  // Settings
  guidanceTitle: 'बिना देखे मार्गदर्शन',
  guidanceMoreBody: 'घड़ी की दिशा और कदमों में निर्देश, कंपन कम्पास और ध्वनि संकेत।',
  shareWalksTitle: 'मेरे रास्ते साझा करें',
  shareWalksMoreBody: 'इससे स्टाफ़ वे रास्ते नक्शे में जोड़ पाता है जो किसी ने नहीं बनाए। किसी भी रास्ते का शुरू और अंत कभी नहीं भेजा जाता।',
  paceTitle: 'आपकी चलने की गति',
  paceLearned: '{speed} किमी/घंटा, {minutes} मिनट की निर्देशित सैर से सीखी गई',
  paceDefault: 'मानक 4.9 किमी/घंटा, जब तक आप निर्देशों के साथ नहीं चलते।',
  paceReset: 'रीसेट करें',

  // Facilities
  facilityDrinkingWater: 'पीने का पानी',
  facilityToilets: 'शौचालय',
  facilityLift: 'लिफ़्ट',
  facilityRamp: 'व्हीलचेयर रैंप',
  facilityParking: 'पार्किंग',
  facilityWifi: 'वाई-फ़ाई',
  facilityCanteen: 'कैंटीन',
  facilityAtm: 'एटीएम',
  facilityMedical: 'चिकित्सा कक्ष',
  facilityLibrary: 'पुस्तकालय',

  // Weekdays
  dayMon: 'सोमवार',
  dayTue: 'मंगलवार',
  dayWed: 'बुधवार',
  dayThu: 'गुरुवार',
  dayFri: 'शुक्रवार',
  daySat: 'शनिवार',
  daySun: 'रविवार',
}

const TABLES: Record<Language, Record<StrKey, string>> = { en, hi }

function fill(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (match, name) =>
    name in vars ? String(vars[name]) : match,
  )
}

interface I18n {
  lang: Language
  setLang: (lang: Language) => void
  t: (key: StrKey, vars?: Record<string, string | number>) => string
}

const I18nContext = createContext<I18n | null>(null)

/**
 * The app's language, English by default and Hindi one tap away.
 *
 * Same shape as ThemeProvider: the stored choice loads asynchronously, and
 * until it arrives the app renders in English — the default for a first
 * launch, and a one-frame difference for a returning Hindi reader.
 *
 * Choosing a language also moves the audio guide's narration preference, so a
 * visitor who reads in Hindi hears Hindi without a second setting to find.
 */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>('en')

  useEffect(() => {
    let cancelled = false
    AsyncStorage.getItem(KEY)
      .then((stored) => {
        if (cancelled) return
        if (stored === 'en' || stored === 'hi') setLangState(stored)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  const setLang = useCallback((next: Language) => {
    setLangState(next)
    AsyncStorage.setItem(KEY, next).catch(() => undefined)
    AsyncStorage.setItem(NARRATION_KEY, next).catch(() => undefined)
  }, [])

  const value = useMemo<I18n>(
    () => ({
      lang,
      setLang,
      t: (key, vars) => fill(TABLES[lang][key] ?? en[key], vars),
    }),
    [lang, setLang],
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18n {
  const value = useContext(I18nContext)
  if (!value) throw new Error('useI18n must be used inside LanguageProvider')
  return value
}

/** The key for the current hour's greeting. */
/**
 * Choose between the English and Hindi versions of a value from the database.
 *
 * Interface text comes from the tables above, but a building's name, its
 * landmark and its capacity come from Supabase, and until now they stayed
 * English whichever language was chosen — a Hindi reader got a Hindi page with
 * English words in the middle of it.
 *
 * Falls back to English whenever the Hindi is missing or blank, which will be
 * the common case for a long while yet. A half-translated row has to read as a
 * page in two languages; it must never read as a page with holes in it.
 */
export function useLocalised() {
  const { lang } = useI18n()

  return useCallback(
    (en: string | null | undefined, hi: string | null | undefined): string | null => {
      if (lang === 'hi' && hi && hi.trim() !== '') return hi
      return en && en.trim() !== '' ? en : null
    },
    [lang],
  )
}

/**
 * The same, for a list stored as two arrays paired by position.
 *
 * Each entry falls back on its own, so a departments list translated halfway
 * shows the Hindi it has and the English it does not — rather than dropping to
 * English wholesale because one entry is missing.
 */
export function useLocalisedList() {
  const { lang } = useI18n()

  return useCallback(
    (en: string[] | null | undefined, hi: string[] | null | undefined): string[] => {
      const base = en ?? []
      if (lang !== 'hi') return base

      const translated = hi ?? []
      return base.map((value, index) => {
        const alternative = translated[index]
        return alternative && alternative.trim() !== '' ? alternative : value
      })
    },
    [lang],
  )
}

export function greetingKey(now = new Date()): StrKey {
  const hour = now.getHours()
  if (hour < 12) return 'goodMorning'
  if (hour < 17) return 'goodAfternoon'
  return 'goodEvening'
}

/** The eight-point compass name for a bearing, as a translatable key. */
export function compassKey(bearing: number): StrKey {
  const points: StrKey[] = ['dirN', 'dirNE', 'dirE', 'dirSE', 'dirS', 'dirSW', 'dirW', 'dirNW']
  return points[Math.round(bearing / 45) % 8]
}

/** Chip/tile label for a building or tourist category, translated. */
export function categoryKey(category: string | null | undefined): StrKey | null {
  switch (category) {
    case 'academic':
      return 'catAcademic'
    case 'hostel':
      return 'catHostel'
    case 'temple':
      return 'catTemple'
    case 'admin':
      return 'catAdmin'
    case 'sports':
      return 'catSports'
    case 'facility':
      return 'catFacility'
    case 'heritage':
      return 'catHeritage'
    case 'garden':
      return 'catGarden'
    case 'research':
      return 'catResearch'
    case 'photo':
      return 'catPhoto'
    default:
      return null
  }
}
