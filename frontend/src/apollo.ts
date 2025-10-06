import { ApolloClient, InMemoryCache, HttpLink, ApolloLink } from "@apollo/client";

const httpLink = new HttpLink({
  uri: import.meta.env.VITE_API_URL,
});

const userLink = new ApolloLink((operation, forward) => {
  operation.setContext(({ headers = {} }) => ({
    headers: {
      ...headers,
      "X-User-Id": import.meta.env.VITE_USER_ID ?? "user1",
    },
  }));
  return forward(operation);
});

export const client = new ApolloClient({
  link: userLink.concat(httpLink),
  cache: new InMemoryCache(),
});
