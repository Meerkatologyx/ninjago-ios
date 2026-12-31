// The same entry point builds with Xcode's SDK and a cross compiler.
#if __has_include(<UIKit/UIKit.h>)
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#import <AVFoundation/AVFoundation.h>
#else
#import "interfaces.h"
#endif

// Foreground game audio follows media volume even when the ringer is muted.
// Keep other apps' audio mixable and do not request background playback.
static void enableGameAudio(void) {
    AVAudioSession *session = [AVAudioSession sharedInstance];
    if ([session setCategory:AVAudioSessionCategoryPlayback
                 withOptions:AVAudioSessionCategoryOptionMixWithOthers error:0]) {
        [session setActive:1 error:0];
    }
}

@interface Controller : UIViewController
@end
@implementation Controller
- (BOOL)prefersStatusBarHidden { return 1; }
- (BOOL)prefersHomeIndicatorAutoHidden { return 1; }
- (void)loadView {
    WKWebViewConfiguration *config = [WKWebViewConfiguration new];
    config.allowsInlineMediaPlayback = 1;
    config.mediaTypesRequiringUserActionForPlayback = 0;
    WKWebView *browser = [[WKWebView alloc] initWithFrame:[UIScreen mainScreen].bounds configuration:config];
    browser.scrollView.scrollEnabled = 0;
    browser.scrollView.bounces = 0;
    browser.scrollView.contentInsetAdjustmentBehavior = 2;
    self.view = browser;
    NSURL *folder = [[[NSBundle mainBundle] resourceURL] URLByAppendingPathComponent:@"www" isDirectory:1];
    [browser loadFileURL:[folder URLByAppendingPathComponent:@"index.html" isDirectory:0] allowingReadAccessToURL:folder];
}
@end

@interface GameDelegate : UIResponder <UIApplicationDelegate>
@property(strong, nonatomic) UIWindow *window;
@end
@implementation GameDelegate
- (BOOL)application:(UIApplication *)app didFinishLaunchingWithOptions:(NSDictionary *)options {
    enableGameAudio();
    self.window = [[UIWindow alloc] initWithFrame:[UIScreen mainScreen].bounds];
    self.window.rootViewController = [Controller new];
    [self.window makeKeyAndVisible];
    return 1;
}
- (void)applicationDidBecomeActive:(UIApplication *)app {
    enableGameAudio();
}
- (void)applicationDidEnterBackground:(UIApplication *)app {
    [[AVAudioSession sharedInstance] setActive:0 error:0];
}
@end
int main(int argc, char **argv) {
    @autoreleasepool {
        return UIApplicationMain(argc, argv, (id)0, @"GameDelegate");
    }
}
