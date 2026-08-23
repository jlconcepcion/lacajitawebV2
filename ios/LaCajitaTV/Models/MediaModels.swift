import Foundation

// MARK: - Feed Response
struct FeedResponse: Codable {
    let heroContent: MediaItem?
    let liveFeed: MediaItem?
    let categories: [Category]

    enum CodingKeys: String, CodingKey {
        case heroContent
        case liveFeed
        case categories
    }
}

// MARK: - Category
struct Category: Codable, Identifiable, Hashable {
    var id: String { name }
    let name: String
    let content: [MediaItem]

    enum CodingKeys: String, CodingKey {
        case name
        case content
    }
}

// MARK: - Media Item
struct MediaItem: Codable, Identifiable, Hashable {
    let id: String
    let title: String
    let description: String?
    let thumbnail: String?
    let category: String?
    let duration: TimeInterval?
    let type: String?
    let isSeries: Bool?
    let episodeCount: Int?
    let streamUrl: String?
    let fileUrl: String?
    let embedUrl: String?
    var selectedEpisode: Episode?

    enum CodingKeys: String, CodingKey {
        case id, title, description, thumbnail, category, duration, type
        case isSeries = "is_series"
        case episodeCount = "episode_count"
        case streamUrl = "stream_url"
        case fileUrl = "file_url"
        case embedUrl = "embed_url"
        case selectedEpisode
    }

    var isSeriesItem: Bool {
        (isSeries ?? false) || type == "video_series" || (episodeCount ?? 0) > 0
    }

    var isLive: Bool {
        type == "live_feed" ||
        (!isSeriesItem && (duration == nil || duration == 0) && streamUrl != nil) ||
        (category?.lowercased().contains("live") == true)
    }

    var effectiveStreamUrl: String? {
        if isSeriesItem, let ep = selectedEpisode {
            return ep.playbackUrl
        }
        return streamUrl ?? fileUrl
    }

    var effectiveEmbedUrl: String? {
        if isSeriesItem, let ep = selectedEpisode {
            return ep.embedUrl
        }
        return embedUrl
    }

    var playbackUrl: String? {
        effectiveStreamUrl
    }

    var formattedDuration: String {
        if isLive { return "En Vivo" }

        if isSeriesItem {
            if let epDur = selectedEpisode?.duration, epDur > 0 {
                let mins = Int(epDur / 60)
                return mins > 0 ? "\(mins) min" : "\(Int(epDur)) seg"
            }
            if let count = episodeCount, count > 0 {
                return "\(count) \(count == 1 ? "episodio" : "episodios")"
            }
            return "Serie"
        }

        guard let dur = duration, dur > 0 else { return "" }
        let mins = Int(dur / 60)
        return mins > 0 ? "\(mins) min" : "\(Int(dur)) seg"
    }
}

// MARK: - Episodes Response
struct EpisodesResponse: Codable {
    let success: Bool
    let episodes: [Episode]
}

// MARK: - Episode
struct Episode: Codable, Identifiable, Hashable {
    let id: String
    let episodeNumber: Int?
    let title: String
    let description: String?
    let thumbnail: String?
    let duration: TimeInterval?
    let type: String?
    let streamUrl: String?
    let fileUrl: String?
    let embedUrl: String?

    enum CodingKeys: String, CodingKey {
        case id, title, description, thumbnail, duration, type
        case episodeNumber = "episode_number"
        case streamUrl = "stream_url"
        case fileUrl = "file_url"
        case embedUrl = "embed_url"
    }

    var playbackUrl: String? {
        streamUrl ?? fileUrl
    }

    var formattedDuration: String {
        guard let dur = duration, dur > 0 else { return "" }
        let mins = Int(dur / 60)
        return mins > 0 ? "\(mins) min" : "\(Int(dur)) seg"
    }
}
