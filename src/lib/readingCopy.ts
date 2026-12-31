import type {CoreReadingLevel, PlaygroundSection} from '../types';

export interface SectionCopy {
  navLabel: string;
  pictureHint: string;
  title: string;
  subtitle: string;
}

export interface ReadingCopySet {
  sections: Record<PlaygroundSection, SectionCopy>;
  friends: {
    consentReminder: string;
    storiesHeading: string;
    shareStoryBtn: string;
    invitationsHeading: string;
    activeFriendsHeading: string;
    circleHeading: string;
    emptyCircle: string;
    qrCardTitle: string;
    qrCardBody: string;
    outgoingHint: string;
    acceptedWaitingHint: string;
    incomingHint: string;
    scanQrBtn: string;
    acceptBtn: string;
    declineBtn: string;
    withdrawBtn: string;
    endFriendshipBtn: string;
    blockBtn: string;
  };
  inbox: {
    emptyNotificationsTitle: string;
    emptyNotificationsBody: string;
    emptyActivityTitle: string;
    emptyActivityBody: string;
    invitationsHeading: string;
    notificationsHeading: string;
    markAllRead: string;
    openInbox: string;
  };
  create: {
    studioTitle: string;
    storyTitle: string;
    editStoryTitle: string;
    studioSubtitle: string;
    storySubtitle: string;
    voiceTip: string;
    approvalHint: string;
  };
  comments: {
    emptyText: string;
    kindHint: string;
    placeholder: string;
    paused: string;
    replyLabel: string;
    voiceHint: string;
  };
  qr: {
    modalTitle: string;
    modalSubtitle: string;
    cardSafetyNote: string;
    pairNote: string;
  };
  watch: {
    subtitle: string;
    addedHeading: string;
  };
  forYou: {
    readAloudLabel: string;
    safePlayerNote: string;
    circleNote: string;
  };
  mySpace: {
    readingCardTitle: string;
    readingCardBody: string;
    openReadingBtn: string;
  };
  accessibility: {
    buttonLabel: string;
    drawerTitle: string;
    drawerSubtitle: string;
    privacyNote: string;
    voiceReady: string;
    voiceUnavailable: string;
  };
  review: {
    listenLabel: string;
    historyBtnLabel: string;
    adultNotePrefix: string;
    guidancePrefix: string;
    privateOnlyHint: string;
    reviseBtn: string;
  };
}

export const READING_COPY: Record<CoreReadingLevel, ReadingCopySet> = {
  early: {
    sections: {
      'for-you': {navLabel: 'Home', pictureHint: '🏠', title: 'Home', subtitle: 'Fun clips for you.'},
      friends: {navLabel: 'Friends', pictureHint: '👋', title: 'Friends', subtitle: 'Your safe friend group.'},
      create: {navLabel: 'Make', pictureHint: '🎨', title: 'Make', subtitle: 'Draw, write, or talk.'},
      inbox: {navLabel: 'Mail', pictureHint: '💌', title: 'Mail', subtitle: 'Notes from friends.'},
      'my-space': {navLabel: 'Me', pictureHint: '⭐', title: 'My Space', subtitle: 'Your saved things.'},
      watch: {navLabel: 'Watch', pictureHint: '🎬', title: 'Watch', subtitle: 'Safe videos to watch.'},
      music: {navLabel: 'Music', pictureHint: '🎵', title: 'Music', subtitle: 'Fun songs and beats.'},
      play: {navLabel: 'Play', pictureHint: '🧩', title: 'Play', subtitle: 'Games to play.'},
      explore: {navLabel: 'Sites', pictureHint: '🌍', title: 'Explore', subtitle: 'Safe sites to visit.'},
      'adult-section': {navLabel: 'Controls', pictureHint: '🔒', title: 'Controls', subtitle: 'Grown-up tools.'},
    },
    friends: {
      consentReminder: "You don't have to be friends with someone just because they asked. It's okay to say no.",
      storiesHeading: 'Stories (1 day)',
      shareStoryBtn: '+ New story',
      invitationsHeading: 'New invites',
      activeFriendsHeading: 'Your friends',
      circleHeading: 'From your friends',
      emptyCircle: 'No posts yet. Make something to share!',
      qrCardTitle: 'Make a friend code',
      qrCardBody: 'This code works one time. Grown-ups say yes first, and you pick yes or no.',
      outgoingHint: 'You sent this. You can take it back.',
      acceptedWaitingHint: 'You said yes! Waiting for grown-ups.',
      incomingHint: 'Tap Yes, No, or wait. You do not need to say why.',
      scanQrBtn: 'Scan code',
      acceptBtn: 'Yes',
      declineBtn: 'No',
      withdrawBtn: 'Take back',
      endFriendshipBtn: 'Stop being friends',
      blockBtn: 'Block',
    },
    inbox: {
      emptyNotificationsTitle: 'All done!',
      emptyNotificationsBody: 'New friend notes will show up here.',
      emptyActivityTitle: 'Nothing new yet',
      emptyActivityBody: 'Like a video or send a note to start.',
      invitationsHeading: 'Friend invites',
      notificationsHeading: 'Notes for you',
      markAllRead: 'All read',
      openInbox: 'See all mail',
    },
    create: {
      studioTitle: 'Make something',
      storyTitle: 'New story',
      editStoryTitle: 'Fix your story',
      studioSubtitle: 'Everything saves here first. You pick what to share.',
      storySubtitle: 'Share a note, drawing, video, or voice clip for 1 day.',
      voiceTip: 'Tap the mic to talk instead of type.',
      approvalHint: 'Your grown-up checks it first before friends see it.',
    },
    comments: {
      emptyText: 'No notes yet. Say something nice!',
      kindHint: 'Be kind. Keep your name and address safe.',
      placeholder: 'Write or tap the mic…',
      paused: 'Notes are paused right now.',
      replyLabel: 'Reply',
      voiceHint: 'Tap mic to speak',
    },
    qr: {
      modalTitle: 'Scan a code',
      modalSubtitle: 'Starts a new invite. You still pick yes or no.',
      cardSafetyNote: 'This code works once. Grown-ups check first, and the friend gets to say yes or no.',
      pairNote: 'Scan this code on the child phone or tablet to link it.',
    },
    watch: {
      subtitle: 'Safe videos picked by your grown-up.',
      addedHeading: 'For you to watch',
    },
    forYou: {
      readAloudLabel: 'Read',
      safePlayerNote: 'Safe video',
      circleNote: 'Friend post',
    },
    mySpace: {
      readingCardTitle: 'Reading & Look',
      readingCardBody: 'Make words bigger, pick a font, or turn on Read Aloud.',
      openReadingBtn: 'Open',
    },
    accessibility: {
      buttonLabel: 'Read & Look',
      drawerTitle: 'Reading & Look',
      drawerSubtitle: 'Pick what feels easiest to read and see.',
      privacyNote: 'Only you and your grown-up can see these settings.',
      voiceReady: 'Tap the mic and talk.',
      voiceUnavailable: 'Voice typing is not supported in this browser.',
    },
    review: {
      listenLabel: 'Listen to note',
      historyBtnLabel: 'Past notes',
      adultNotePrefix: 'From your grown-up:',
      guidancePrefix: 'How to try again:',
      privateOnlyHint: 'Stays safe and private with you.',
      reviseBtn: 'Fix & Send Again',
    },
  },
  developing: {
    sections: {
      'for-you': {navLabel: 'For You', pictureHint: '🏠', title: 'For You', subtitle: 'Curated videos and posts.'},
      friends: {navLabel: 'Friends', pictureHint: '👋', title: 'Friends', subtitle: 'Your safe friend circle.'},
      create: {navLabel: 'Create', pictureHint: '🎨', title: 'Create', subtitle: 'Make art, audio, or stories.'},
      inbox: {navLabel: 'Inbox', pictureHint: '💌', title: 'Inbox', subtitle: 'Messages and updates.'},
      'my-space': {navLabel: 'My Space', pictureHint: '⭐', title: 'My Space', subtitle: 'Favorites and saves.'},
      watch: {navLabel: 'Watch', pictureHint: '🎬', title: 'Watch', subtitle: 'Videos picked for you.'},
      music: {navLabel: 'Music', pictureHint: '🎵', title: 'Music', subtitle: 'Play fun sounds and loops.'},
      play: {navLabel: 'Play', pictureHint: '🧩', title: 'Play', subtitle: 'Games and puzzles.'},
      explore: {navLabel: 'Explore', pictureHint: '🌍', title: 'Explore', subtitle: 'Approved websites.'},
      'adult-section': {navLabel: 'Controls', pictureHint: '🔒', title: 'Controls', subtitle: 'Grown-up settings.'},
    },
    friends: {
      consentReminder: "You don't have to be friends with someone just because they asked. It's okay to say no.",
      storiesHeading: '24-Hour Stories',
      shareStoryBtn: '+ Share a story',
      invitationsHeading: 'Friend Invitations',
      activeFriendsHeading: 'Your Approved Friends',
      circleHeading: 'Latest from Friends',
      emptyCircle: 'No friend posts yet. Share something from Create!',
      qrCardTitle: 'Create a Friend QR Code',
      qrCardBody: 'QR codes work once and expire in 24 hours. Scanning only sends an invite—both grown-ups approve and the friend chooses.',
      outgoingHint: 'You sent this invite. You can withdraw it anytime.',
      acceptedWaitingHint: 'You said yes! Waiting for grown-ups to check.',
      incomingHint: 'Accept, decline with no reason needed, or leave it waiting.',
      scanQrBtn: 'Scan QR',
      acceptBtn: 'Accept',
      declineBtn: 'Decline',
      withdrawBtn: 'Withdraw',
      endFriendshipBtn: 'End friendship',
      blockBtn: 'Block',
    },
    inbox: {
      emptyNotificationsTitle: 'All caught up!',
      emptyNotificationsBody: 'Shared videos, likes, and friend notes will appear here.',
      emptyActivityTitle: 'Nothing new here yet',
      emptyActivityBody: 'Like, comment, or share a video to see updates.',
      invitationsHeading: 'Friend Invitations',
      notificationsHeading: 'Notifications',
      markAllRead: 'Mark all read',
      openInbox: 'Open Inbox',
    },
    create: {
      studioTitle: 'Create Studio',
      storyTitle: 'New 24h Story',
      editStoryTitle: 'Edit Story',
      studioSubtitle: 'Everything saves privately here first. Sharing is your choice.',
      storySubtitle: 'Share a moment with friends. Stories fade after 24 hours.',
      voiceTip: 'Use the microphone button to speak your text.',
      approvalHint: 'Your grown-up reviews new posts before friends see them.',
    },
    comments: {
      emptyText: 'No comments yet. Say something kind!',
      kindHint: 'Keep it kind · never share personal details.',
      placeholder: 'Write or speak a kind comment…',
      paused: 'Comments are paused by your grown-up right now.',
      replyLabel: 'Reply',
      voiceHint: 'Speak comment',
    },
    qr: {
      modalTitle: 'Scan Friend or Family QR',
      modalSubtitle: 'Starts a pending invite—adults approve and the child chooses.',
      cardSafetyNote: 'Single-use code only. No emails or passwords shared. Scanning only creates a pending invite.',
      pairNote: 'Open this link or scan the QR code on the child device to connect it.',
    },
    watch: {
      subtitle: 'Videos chosen by your grown-ups play right inside the app.',
      addedHeading: 'Added for You',
    },
    forYou: {
      readAloudLabel: 'Listen',
      safePlayerNote: 'Safe player',
      circleNote: 'Friend circle',
    },
    mySpace: {
      readingCardTitle: 'Reading & Display',
      readingCardBody: 'Change reading style, fonts, spacing, or Read Aloud options.',
      openReadingBtn: 'Customize',
    },
    accessibility: {
      buttonLabel: 'Reading',
      drawerTitle: 'Reading & Display',
      drawerSubtitle: 'Adjust words, fonts, spacing, and voice tools to fit you.',
      privacyNote: 'These choices stay private to you and your grown-up.',
      voiceReady: 'Tap the mic and start speaking.',
      voiceUnavailable: 'Speech-to-text is not available in this browser.',
    },
    review: {
      listenLabel: 'Listen to feedback',
      historyBtnLabel: 'Review history',
      adultNotePrefix: 'Note from your grown-up:',
      guidancePrefix: 'How to update for sharing:',
      privateOnlyHint: 'Kept private in My Space — only you and your grown-ups see this.',
      reviseBtn: 'Revise & Resubmit',
    },
  },
  confident: {
    sections: {
      'for-you': {navLabel: 'For You', pictureHint: '🏠', title: 'For You', subtitle: 'Discover approved videos and friend creations.'},
      friends: {navLabel: 'Friends', pictureHint: '👋', title: 'Friends', subtitle: 'Your closed, dual-consent friend circle.'},
      create: {navLabel: 'Create', pictureHint: '🎨', title: 'Create Studio', subtitle: 'Create drawings, voice notes, videos, and stories.'},
      inbox: {navLabel: 'Inbox', pictureHint: '💌', title: 'Inbox', subtitle: 'Activity, comments, shares, and invitations.'},
      'my-space': {navLabel: 'My Space', pictureHint: '⭐', title: 'My Space', subtitle: 'Your favorites, stories, and saved keepsakes.'},
      watch: {navLabel: 'Watch', pictureHint: '🎬', title: 'Watch', subtitle: 'Curated videos and interactive storyboards.'},
      music: {navLabel: 'Music', pictureHint: '🎵', title: 'Music', subtitle: 'Explore gentle beats, melodies, and sound loops.'},
      play: {navLabel: 'Play', pictureHint: '🧩', title: 'Play', subtitle: 'Creative puzzles and calm mini-games.'},
      explore: {navLabel: 'Explore', pictureHint: '🌍', title: 'Explore', subtitle: 'Family-approved learning destinations.'},
      'adult-section': {navLabel: 'Controls', pictureHint: '🔒', title: 'Controls', subtitle: 'Supervision and family settings.'},
    },
    friends: {
      consentReminder: "You don't have to be friends with someone just because they asked. It's okay to say no.",
      storiesHeading: '24h Stories',
      shareStoryBtn: '+ Share a story',
      invitationsHeading: 'Friend Invitations',
      activeFriendsHeading: 'Your Approved Friends',
      circleHeading: 'Latest from Your Circle',
      emptyCircle: 'No friend posts yet. Share something from Create to start the feed!',
      qrCardTitle: 'Create a Single-Use QR Invitation',
      qrCardBody: 'QR codes expire after 24 hours, work once, and never contain emails or passwords. Scanning only sends an invitation—both grown-ups must approve and the invited child always chooses whether to accept.',
      outgoingHint: 'You sent this invitation. You can withdraw it anytime.',
      acceptedWaitingHint: 'You said yes! Waiting for grown-ups to finish checking.',
      incomingHint: 'You can accept, decline with no reason needed, or just leave it unanswered.',
      scanQrBtn: 'Scan QR Invite',
      acceptBtn: 'Accept',
      declineBtn: 'Decline',
      withdrawBtn: 'Withdraw',
      endFriendshipBtn: 'End friendship',
      blockBtn: 'Block',
    },
    inbox: {
      emptyNotificationsTitle: 'All caught up!',
      emptyNotificationsBody: 'When friends share videos, like your posts, or leave comments, they will pop up right here.',
      emptyActivityTitle: 'Nothing new here yet',
      emptyActivityBody: 'Like, comment, or share a video to see updates from your circle.',
      invitationsHeading: 'Friend Invitations',
      notificationsHeading: 'Notifications',
      markAllRead: 'Mark all read',
      openInbox: 'Open full Inbox',
    },
    create: {
      studioTitle: 'Create Studio',
      storyTitle: 'New 24h Story',
      editStoryTitle: 'Edit Story',
      studioSubtitle: 'Everything saves privately to this device first. Sharing is always your choice.',
      storySubtitle: 'Share a moment with your approved friends. Stories disappear after 24 hours.',
      voiceTip: 'Tap the microphone icon in any writing box to dictate your words aloud.',
      approvalHint: 'Submissions are reviewed by an authorized grown-up before friends can see them.',
    },
    comments: {
      emptyText: 'No comments yet. Start a friendly conversation with your circle.',
      kindHint: 'Keep it kind · never share personal details.',
      placeholder: 'Add a kind comment…',
      paused: 'Comments are paused by your grown-up right now.',
      replyLabel: 'Reply',
      voiceHint: 'Dictate comment',
    },
    qr: {
      modalTitle: 'Scan Family or Friend QR',
      modalSubtitle: 'Only starts a pending invitation — requires adult approval and the child’s choice to accept',
      cardSafetyNote: 'Contains only a temporary single-use invite token — never exposes account emails or credentials. Scanning only creates a pending invitation; friendships require both adult approval and the invited child’s own choice to accept.',
      pairNote: 'Open this link or scan the QR code on your child’s phone or tablet, then sign in once inside Settings → Manage to sync your family feed and time limits.',
    },
    watch: {
      subtitle: 'Videos added by your grown-ups play right inside Kids Playground, plus offline science storyboards below.',
      addedHeading: 'Added for You',
    },
    forYou: {
      readAloudLabel: 'Read aloud',
      safePlayerNote: 'In-app safe player',
      circleNote: 'Family & friends circle',
    },
    mySpace: {
      readingCardTitle: 'Reading & Display',
      readingCardBody: 'Personalize reading level, font style, text spacing, high contrast, and read-aloud speed.',
      openReadingBtn: 'Customize',
    },
    accessibility: {
      buttonLabel: 'Reading & Display',
      drawerTitle: 'Reading & Display',
      drawerSubtitle: 'Tailor reading style, visual comfort, read-aloud speed, and voice typing.',
      privacyNote: 'Your reading and display preferences are private to you and authorized adults—never shown publicly or used to rank anyone.',
      voiceReady: 'Speak naturally — tap the mic again when finished.',
      voiceUnavailable: 'Speech-to-text is not supported in this browser.',
    },
    review: {
      listenLabel: 'Listen to feedback',
      historyBtnLabel: 'Review history',
      adultNotePrefix: 'Note from your grown-up:',
      guidancePrefix: 'How to make it ready to share:',
      privateOnlyHint: 'Kept private for you and your grown-ups — never visible to other kids.',
      reviseBtn: 'Revise & Resubmit',
    },
  },
};

export function getReadingCopy(level: CoreReadingLevel): ReadingCopySet {
  return READING_COPY[level] || READING_COPY.confident;
}
