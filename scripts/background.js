// Service worker: registers a right-click shortcut for Picture-in-Picture.
// Menus persist across worker restarts, so create them only on install/update.
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'oneclickyt-pip',
      title: 'OneClickYT: Toggle Picture-in-Picture',
      contexts: ['page', 'video'],
      documentUrlPatterns: ['*://*.youtube.com/*']
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== 'oneclickyt-pip' || !tab?.id) return;
  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: async () => {
      const video = document.querySelector('#movie_player video') || document.querySelector('video');
      if (!video) return;
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await video.requestPictureInPicture();
    }
  });
});
