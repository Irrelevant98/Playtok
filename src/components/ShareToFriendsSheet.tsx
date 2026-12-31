import React, {useState} from 'react';
import {Check, Send, UserPlus, Users, X} from 'lucide-react';
import {useApp} from '../hooks/useAppContext';
import {AVATAR_COLORS, isFriendshipActive, type CuratedMediaItem} from '../types';

interface ShareToFriendsSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  itemType: 'video' | 'post';
  media?: CuratedMediaItem;
}

export const ShareToFriendsSheet: React.FC<ShareToFriendsSheetProps> = ({
  open,
  onClose,
  title,
  itemType,
  media,
}) => {
  const {activeChild, friendRequests, shareItemWithFriends, setSection} = useApp();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sending, setSending] = useState(false);

  if (!open) return null;

  const approvedFriends = friendRequests.filter((f) => isFriendshipActive(f));
  const getFriendName = (fr: (typeof approvedFriends)[number]) =>
    fr.requesterChildName === activeChild.displayName
      ? fr.recipientChildName
      : fr.requesterChildName;

  const toggleFriend = (requestId: string) => {
    setSelectedIds((prev) =>
      prev.includes(requestId) ? prev.filter((id) => id !== requestId) : [...prev, requestId],
    );
  };

  const selectAll = () => {
    if (selectedIds.length === approvedFriends.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(approvedFriends.map((f) => f.requestId));
    }
  };

  const handleSend = async () => {
    if (selectedIds.length === 0 || sending) return;
    setSending(true);
    try {
      const targets = approvedFriends.filter((f) => selectedIds.includes(f.requestId));
      await shareItemWithFriends({
        itemTitle: title,
        itemType,
        friendNames: targets.map(getFriendName),
        friendRequestIds: targets.map((f) => f.requestId),
        media,
      });
      setSelectedIds([]);
      onClose();
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end lg:items-center lg:justify-center p-0 lg:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Share video with friends"
      onClick={onClose}
    >
      <div
        className="w-full lg:max-w-md rounded-t-3xl lg:rounded-3xl bg-white dark:bg-surface-dark border-t lg:border border-slate-200 dark:border-slate-700 p-5 pb-safe space-y-4 shadow-2xl animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="lg:hidden flex justify-center -mt-1">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600" />
        </div>

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Share with Friends
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share sheet"
            className="min-h-[38px] min-w-[38px] rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {approvedFriends.length === 0 ? (
          <div className="py-6 text-center space-y-3">
            <Users className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
              No friends connected yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
              Add a friend in the Friends tab to share your favorite videos with them.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                setSection('friends');
              }}
              className="min-h-[42px] px-4 rounded-full bg-coral text-white text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              <span>Go to Friends</span>
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Pick who to send this {itemType === 'video' ? 'video' : 'post'} to
              </span>
              {approvedFriends.length > 1 && (
                <button
                  type="button"
                  onClick={selectAll}
                  className="text-xs font-semibold text-coral cursor-pointer"
                >
                  {selectedIds.length === approvedFriends.length ? 'Clear all' : 'Select all'}
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 overflow-x-auto scrollbar-none pb-1 pt-1">
              {approvedFriends.map((fr, idx) => {
                const name = getFriendName(fr);
                const first = name.split(' ')[0];
                const selected = selectedIds.includes(fr.requestId);
                return (
                  <button
                    key={fr.requestId}
                    type="button"
                    onClick={() => toggleFriend(fr.requestId)}
                    className="flex flex-col items-center gap-1.5 min-w-[68px] cursor-pointer group"
                  >
                    <div
                      className={`relative h-14 w-14 rounded-full flex items-center justify-center text-white text-lg font-semibold transition-transform group-active:scale-95 ${
                        selected
                          ? 'ring-3 ring-coral ring-offset-2 ring-offset-white dark:ring-offset-surface-dark'
                          : ''
                      }`}
                      style={{backgroundColor: AVATAR_COLORS[(idx + 1) % AVATAR_COLORS.length]}}
                    >
                      {first[0]?.toUpperCase() || '?'}
                      {selected && (
                        <span className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-full bg-coral text-white flex items-center justify-center ring-2 ring-white dark:ring-surface-dark">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-medium text-slate-800 dark:text-slate-100 truncate max-w-[68px]">
                      {first}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={selectedIds.length === 0 || sending}
              onClick={handleSend}
              className="w-full min-h-[46px] rounded-full bg-coral text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-coral-hover disabled:opacity-45 transition-colors cursor-pointer"
            >
              <Send className="h-4 w-4" />
              <span>
                {sending
                  ? 'Sending…'
                  : selectedIds.length === 0
                    ? 'Pick a friend to share'
                    : `Send to ${selectedIds.length} ${selectedIds.length === 1 ? 'friend' : 'friends'}`}
              </span>
            </button>
            <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
              Your friend’s grown-up approves every shared {itemType === 'video' ? 'video' : 'post'} before they see it.
            </p>
          </>
        )}
      </div>
    </div>
  );
};
