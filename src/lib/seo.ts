export const SITE_URL = "https://ai-usage-widgets.jagoba.dev";

export function serializeJsonLd(data: object) {
    return JSON.stringify(data).replaceAll("<", "\\u003c");
}

interface Software {
    name: string;
    description: string;
    downloadUrl: string;
    repositoryUrl: string;
    author: { name: string; url: string };
}

export function softwareJsonLd({ name, description, downloadUrl, repositoryUrl, author }: Software) {
    return {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name,
        description,
        url: `${SITE_URL}/`,
        downloadUrl,
        operatingSystem: "Windows",
        applicationCategory: "DeveloperApplication",
        license: `${repositoryUrl}/blob/main/LICENSE.txt`,
        author: { "@type": "Person", ...author },
    };
}
