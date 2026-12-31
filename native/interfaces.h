// Declarations for the public Apple APIs referenced by the Linux build.
// All implementations are provided by the operating system.
typedef _Bool BOOL;
typedef struct CGRect { struct {double x,y;} origin; struct {double width,height;} size; } CGRect;
@class NSString, UIApplication, NSDictionary, NSURL;
__attribute__((objc_root_class))
@interface NSObject
+ (instancetype)alloc;
+ (instancetype)new;
@end
@protocol UIApplicationDelegate
@end
@interface UIResponder : NSObject @end
@interface UIView : UIResponder @end
@interface UIViewController : UIResponder
@property(strong) UIView *view;
@end
@interface UIWindow : UIView
- (instancetype)initWithFrame:(CGRect)rect;
@property(strong) UIViewController *rootViewController;
- (void)makeKeyAndVisible;
@end
@interface UIScreen : NSObject
+ (UIScreen *)mainScreen;
@property(readonly) CGRect bounds;
@end
@interface NSURL : NSObject
- (NSURL *)URLByAppendingPathComponent:(NSString *)component isDirectory:(BOOL)dir;
@end
@interface NSBundle : NSObject
+ (NSBundle *)mainBundle;
- (NSURL *)resourceURL;
@end
@class NSError;
extern NSString *const AVAudioSessionCategoryPlayback;
enum { AVAudioSessionCategoryOptionMixWithOthers = 1 };
@interface AVAudioSession : NSObject
+ (instancetype)sharedInstance;
- (BOOL)setCategory:(NSString *)category withOptions:(unsigned long)options error:(NSError **)error;
- (BOOL)setActive:(BOOL)active error:(NSError **)error;
@end
@interface WKWebViewConfiguration : NSObject
@property BOOL allowsInlineMediaPlayback;
@property unsigned long mediaTypesRequiringUserActionForPlayback;
@end
@interface UIScrollView : UIView
@property BOOL scrollEnabled, bounces;
@property long contentInsetAdjustmentBehavior;
@end
@interface WKWebView : UIView
- (instancetype)initWithFrame:(CGRect)rect configuration:(WKWebViewConfiguration *)config;
@property(readonly) UIScrollView *scrollView;
- (id)loadFileURL:(NSURL *)file allowingReadAccessToURL:(NSURL *)folder;
@end
extern int UIApplicationMain(int, char **, NSString *, NSString *);
