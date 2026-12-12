import AuthenticationServices
import Capacitor

@objc(AuthSessionPlugin)
public class AuthSessionPlugin: CAPPlugin, CAPBridgedPlugin, ASWebAuthenticationPresentationContextProviding {
    public let identifier = "AuthSessionPlugin"
    public let jsName = "AuthSession"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise)
    ]

    private let callbackScheme = "io.github.victorwong123.strengthos"
    private let callbackHost = "auth"
    private let callbackPath = "/callback"
    private var authSession: ASWebAuthenticationSession?

    @objc func start(_ call: CAPPluginCall) {
        guard authSession == nil else {
            call.reject("Another sign-in is already in progress.", "AUTH_IN_PROGRESS")
            return
        }
        guard
            let rawURL = call.getString("url"),
            let url = URL(string: rawURL),
            url.scheme == "https",
            url.host != nil
        else {
            call.reject("The sign-in URL is invalid.", "AUTH_INVALID_URL")
            return
        }

        DispatchQueue.main.async {
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: self.callbackScheme) { [weak self] callbackURL, error in
                defer { self?.authSession = nil }
                if let authError = error as? ASWebAuthenticationSessionError, authError.code == .canceledLogin {
                    call.reject("Google sign-in was canceled.", "AUTH_CANCELED")
                    return
                }
                guard error == nil else {
                    call.reject("Google sign-in could not be completed.", "AUTH_FAILED")
                    return
                }
                guard
                    let callbackURL,
                    callbackURL.scheme == self?.callbackScheme,
                    callbackURL.host == self?.callbackHost,
                    callbackURL.path == self?.callbackPath
                else {
                    call.reject("Google sign-in returned an invalid callback.", "AUTH_INVALID_CALLBACK")
                    return
                }
                call.resolve(["callbackUrl": callbackURL.absoluteString])
            }
            session.presentationContextProvider = self
            session.prefersEphemeralWebBrowserSession = false
            self.authSession = session
            if !session.start() {
                self.authSession = nil
                call.reject("Google sign-in could not be started.", "AUTH_START_FAILED")
            }
        }
    }

    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        bridge?.viewController?.view.window ?? ASPresentationAnchor()
    }
}
