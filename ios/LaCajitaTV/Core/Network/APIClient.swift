import CryptoKit
import Foundation

/// Pins the first-party API host (tvappbuilder.com) to its CA chain (intermediate + root,
/// not the leaf) rather than trusting any system-installed CA. Same rationale and the same
/// pins as `network_security_config.xml`'s Android `<pin-set>` — pinning the CA instead of
/// the short-lived leaf certificate means routine cert renewal doesn't break the app; only a
/// CA/intermediate change requires updating these hashes. Extracted 2026-08-16 from the live
/// tvappbuilder.com chain (Google Trust Services). Full-certificate SHA-256, not SPKI-only,
/// since Apple has no built-in SPKI pinning API without hand-rolling ASN.1 key headers.
final class PinnedSessionDelegate: NSObject, URLSessionDelegate {
    static let pinnedHost = "tvappbuilder.com"

    /// SHA-256 of the DER-encoded certificate (not just the public key).
    private static let pinnedCertHashes: Set<String> = [
        "HfwWBfutNY2LyET3bRUgP6ycpcGnn9SFf/ryhk++v5Y=", // Google Trust Services intermediate "WE1"
        "drJ7gKWAJ9w88dpo2sFwEO2TmX0LYD4vrb6FASSTtac="  // Google Trust Services root "GTS Root R4" (backup)
    ]

    /// After this date, pinning fails open (falls back to normal system trust) so a build that
    /// never gets its pins refreshed can't hard-lock users out if the CA changes unexpectedly.
    private static let pinExpiration: Date = {
        var components = DateComponents()
        components.year = 2028
        components.month = 2
        components.day = 16
        return Calendar(identifier: .gregorian).date(from: components) ?? .distantFuture
    }()

    func urlSession(
        _ session: URLSession,
        didReceive challenge: URLAuthenticationChallenge,
        completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
    ) {
        guard challenge.protectionSpace.host == Self.pinnedHost,
              challenge.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust,
              let serverTrust = challenge.protectionSpace.serverTrust else {
            completionHandler(.performDefaultHandling, nil)
            return
        }

        if Date() > Self.pinExpiration {
            completionHandler(.performDefaultHandling, nil)
            return
        }

        var error: CFError?
        guard SecTrustEvaluateWithError(serverTrust, &error) else {
            completionHandler(.cancelAuthenticationChallenge, nil)
            return
        }

        let chain = (SecTrustCopyCertificateChain(serverTrust) as? [SecCertificate]) ?? []
        let chainMatchesPin = chain.contains { certificate in
            let data = SecCertificateCopyData(certificate) as Data
            let hash = Data(SHA256.hash(data: data)).base64EncodedString()
            return Self.pinnedCertHashes.contains(hash)
        }

        if chainMatchesPin {
            completionHandler(.useCredential, URLCredential(trust: serverTrust))
        } else {
            completionHandler(.cancelAuthenticationChallenge, nil)
        }
    }
}

enum NetworkError: LocalizedError {
    case invalidURL
    case serverError(Int)
    case decodingError(Error)
    case unknown(Error)

    var errorDescription: String? {
        switch self {
        case .invalidURL:
            return "URL no válida para la petición."
        case .serverError(let code):
            return "Error del servidor con código HTTP \(code)."
        case .decodingError(let err):
            return "Error decodificando respuesta JSON: \(err.localizedDescription)"
        case .unknown(let err):
            return err.localizedDescription
        }
    }
}

private struct CachedEpisodes {
    let episodes: [Episode]
    let fetchedAt: Date
}

actor APIClient {
    static let shared = APIClient()

    private static let episodeCacheTTL: TimeInterval = 15 * 60

    private let baseURL = "https://tvappbuilder.com/API/V1/embed"
    private let churchId = "141"
    private let session: URLSession
    private let sessionDelegate: PinnedSessionDelegate?

    private var episodeCache: [String: CachedEpisodes] = [:]

    init(session: URLSession? = nil) {
        if let session {
            self.session = session
            self.sessionDelegate = nil
        } else {
            let delegate = PinnedSessionDelegate()
            self.sessionDelegate = delegate
            self.session = URLSession(configuration: .default, delegate: delegate, delegateQueue: nil)
        }
    }

    private func buildURL(path: String, queryItems: [URLQueryItem]) throws -> URL {
        guard var components = URLComponents(string: "\(baseURL)/\(path)") else {
            throw NetworkError.invalidURL
        }
        components.queryItems = queryItems
        guard let url = components.url else {
            throw NetworkError.invalidURL
        }
        return url
    }

    func fetchFeed() async throws -> FeedResponse {
        let url = try buildURL(path: "feed.php", queryItems: [URLQueryItem(name: "church", value: churchId)])

        var request = URLRequest(url: url)
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.timeoutInterval = 20

        let (data, response) = try await session.data(for: request)

        guard let httpResponse = response as? HTTPURLResponse else {
            throw NetworkError.serverError(-1)
        }

        guard (200...299).contains(httpResponse.statusCode) else {
            throw NetworkError.serverError(httpResponse.statusCode)
        }

        do {
            let decoder = JSONDecoder()
            return try decoder.decode(FeedResponse.self, from: data)
        } catch {
            throw NetworkError.decodingError(error)
        }
    }

    func fetchEpisodes(for seriesId: String) async throws -> [Episode] {
        if let cached = episodeCache[seriesId], Date().timeIntervalSince(cached.fetchedAt) < Self.episodeCacheTTL {
            return cached.episodes
        }

        let url = try buildURL(path: "episodes.php", queryItems: [
            URLQueryItem(name: "church", value: churchId),
            URLQueryItem(name: "series_id", value: seriesId)
        ])

        var request = URLRequest(url: url)
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.timeoutInterval = 20

        let (data, response) = try await session.data(for: request)

        guard let httpResponse = response as? HTTPURLResponse, (200...299).contains(httpResponse.statusCode) else {
            throw NetworkError.serverError((response as? HTTPURLResponse)?.statusCode ?? -1)
        }

        do {
            let decoder = JSONDecoder()
            let result = try decoder.decode(EpisodesResponse.self, from: data)
            let episodes = result.episodes
            let hasNumbers = episodes.contains { ($0.episodeNumber ?? 0) > 0 }
            let sorted = hasNumbers ? episodes.sorted { ($0.episodeNumber ?? 0) > ($1.episodeNumber ?? 0) } : episodes
            episodeCache[seriesId] = CachedEpisodes(episodes: sorted, fetchedAt: Date())
            return sorted
        } catch {
            throw NetworkError.decodingError(error)
        }
    }
}
