import { gql } from "@apollo/client";

export const Q_FILES = gql`
query Files($filter: FileFilter, $page: Page!) {
  files(filter: $filter, page: $page) {
    total
    items {
      id filename size mime createdAt refCount downloadCount tags
    }
  }
}
`;

export const Q_STATS = gql`
query Stats($ownerID: String!) {
  storageStats(ownerID: $ownerID) {
    ownerID usedBytes originalBytes savingsBytes savingsPercent
  }
}
`;

export const M_SHARE_PUBLIC = gql`
mutation Share($fileID: String!, $requesterID: String!) {
  shareFilePublic(fileID: $fileID, requesterID: $requesterID) {
    id visibility shareToken
  }
}
`;

export const M_MAKE_PRIVATE = gql`
mutation MakePrivate($fileID: String!, $requesterID: String!) {
  makeFilePrivate(fileID: $fileID, requesterID: $requesterID) {
    id visibility
  }
}
`;

export const M_DELETE = gql`
mutation Delete($fileID: String!, $requesterID: String!) {
  deleteFile(fileID: $fileID, requesterID: $requesterID)
}
`;

export const M_ADD_TAGS = gql`
mutation AddTags($fileID: String!, $tags: [String!]!, $requesterID: String!) {
  addTags(fileID: $fileID, tags: $tags, requesterID: $requesterID)
}
`;

export const M_REMOVE_TAGS = gql`
mutation RemoveTags($fileID: String!, $tags: [String!]!, $requesterID: String!) {
  removeTags(fileID: $fileID, tags: $tags, requesterID: $requesterID)
}
`;
