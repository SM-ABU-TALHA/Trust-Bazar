import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * Category browsing shares the search experience; this route keeps the
 * `/category/:slug` deep link working for campaign links and the home chips.
 */
export default function CategoryScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  return <Redirect href={{ pathname: '/search', params: { categorySlug: slug } }} />;
}
