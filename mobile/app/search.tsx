import * as React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  BarChart3,
  ChevronRight,
  Clock,
  CreditCard,
  Landmark,
  Receipt,
  Search,
  Settings,
  Tag,
  Users,
  X,
} from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import { CredBadge, CredCard, Kicker, MoneyText } from '@/components/CredUI';
import { apiFetch } from '@/lib/api';
import { formatDateIN } from '@/lib/paise';
import { FONTS } from '@/theme/tokens';
import type { GlobalSearchResults } from '@/types/finance';

const RECENT_SEARCH_KEY = 'kaasu_recent_searches_v1';

const EMPTY_RESULTS: GlobalSearchResults = {
  transactions: [],
  people: [],
  loans: [],
  categories: [],
};

export default function GlobalSearchScreen() {
  const { colors } = useApp();
  const router = useRouter();
  const inputRef = React.useRef<TextInput>(null);

  const [query, setQuery] = React.useState('');
  const [results, setResults] = React.useState<GlobalSearchResults>(EMPTY_RESULTS);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [recentSearches, setRecentSearches] = React.useState<string[]>([]);

  React.useEffect(() => {
    void AsyncStorage.getItem(RECENT_SEARCH_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          setRecentSearches(parsed.filter((s): s is string => typeof s === 'string').slice(0, 6));
        }
      })
      .catch(() => {});
  }, []);

  const saveRecentSearch = React.useCallback((term: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(
        0,
        6,
      );
      void AsyncStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const clearRecentSearches = React.useCallback(() => {
    setRecentSearches([]);
    void AsyncStorage.removeItem(RECENT_SEARCH_KEY).catch(() => {});
  }, []);

  React.useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(EMPTY_RESULTS);
      setLoading(false);
      setError(null);
      return;
    }

    let alive = true;
    setLoading(true);
    setError(null);

    const timer = setTimeout(() => {
      void apiFetch<GlobalSearchResults>(`/api/search?q=${encodeURIComponent(trimmed)}`)
        .then((res) => {
          if (!alive) return;
          setResults(res);
          saveRecentSearch(trimmed);
        })
        .catch((err) => {
          if (!alive) return;
          setError(err instanceof Error ? err.message : 'Search unavailable while offline');
        })
        .finally(() => {
          if (alive) setLoading(false);
        });
    }, 200);

    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [query, saveRecentSearch]);

  const totalMatches =
    results.transactions.length +
    results.people.length +
    results.loans.length +
    results.categories.length;

  const quickNav = [
    { label: 'Insights & Forecast', icon: BarChart3, route: '/insights' as const },
    { label: 'Loans & EMIs', icon: Landmark, route: '/loans' as const },
    { label: 'Credit Cards', icon: CreditCard, route: '/(tabs)/cards' as const },
    { label: 'People Ledger', icon: Users, route: '/(tabs)/people' as const },
    { label: 'Settings & Export', icon: Settings, route: '/settings' as const },
  ];

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* Search Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}
      >
        <Pressable
          onPress={() => router.back()}
          accessibilityLabel="Go back"
          style={{
            width: 38,
            height: 38,
            borderWidth: 1,
            borderColor: colors.borderStrong,
            backgroundColor: colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <ArrowLeft size={17} color={colors.ink} />
        </Pressable>

        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            height: 42,
            borderWidth: 1,
            borderColor: colors.borderStrong,
            backgroundColor: colors.surface,
            paddingHorizontal: 12,
          }}
        >
          <Search size={15} color={colors.inkMuted} />
          <TextInput
            ref={inputRef}
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder="Search transactions, people, loans..."
            placeholderTextColor={colors.inkMuted}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
            style={{
              flex: 1,
              color: colors.ink,
              fontFamily: FONTS.sansRegular,
              fontSize: 14,
            }}
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <X size={15} color={colors.inkMuted} />
            </Pressable>
          )}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 16 }}
        keyboardShouldPersistTaps="handled"
      >
        {!query.trim() ? (
          <>
            {recentSearches.length > 0 && (
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Kicker>RECENT SEARCHES</Kicker>
                  <Pressable onPress={clearRecentSearches} hitSlop={8}>
                    <Kicker color={colors.ink}>CLEAR</Kicker>
                  </Pressable>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {recentSearches.map((term) => (
                    <Pressable
                      key={term}
                      onPress={() => setQuery(term)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        paddingHorizontal: 11,
                        paddingVertical: 7,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.surface,
                      }}
                    >
                      <Clock size={11} color={colors.inkMuted} />
                      <Text style={{ fontFamily: FONTS.monoMedium, fontSize: 11.5, color: colors.ink }}>
                        {term}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            <View style={{ gap: 8 }}>
              <Kicker>QUICK JUMP</Kicker>
              <CredCard>
                {quickNav.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <Pressable
                      key={item.label}
                      onPress={() => router.push(item.route)}
                      style={({ pressed }) => ({
                        borderTopWidth: idx === 0 ? 0 : 1,
                        borderTopColor: colors.divider,
                        paddingHorizontal: 15,
                        paddingVertical: 13,
                        backgroundColor: pressed ? colors.surfaceElevated : colors.surface,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      })}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
                        <Icon size={16} color={colors.inkSecondary} />
                        <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 14, color: colors.ink }}>
                          {item.label}
                        </Text>
                      </View>
                      <ChevronRight size={15} color={colors.inkMuted} />
                    </Pressable>
                  );
                })}
              </CredCard>
            </View>
          </>
        ) : loading ? (
          <View style={{ paddingVertical: 44, alignItems: 'center', gap: 10 }}>
            <ActivityIndicator size="small" color={colors.ink} />
            <Kicker>SEARCHING LEDGER...</Kicker>
          </View>
        ) : error ? (
          <CredCard style={{ padding: 16, borderColor: colors.danger, gap: 6 }}>
            <Kicker color={colors.danger}>SEARCH ERROR</Kicker>
            <Text style={{ fontFamily: FONTS.sansRegular, fontSize: 13, color: colors.inkSecondary }}>
              {error}
            </Text>
          </CredCard>
        ) : totalMatches === 0 ? (
          <CredCard style={{ padding: 24, alignItems: 'center', gap: 6 }}>
            <Kicker>NO MATCHES</Kicker>
            <Text style={{ fontFamily: FONTS.sansRegular, fontSize: 13.5, color: colors.inkSecondary, textAlign: 'center' }}>
              No transactions, people, loans, or categories matched &ldquo;{query.trim()}&rdquo;.
            </Text>
          </CredCard>
        ) : (
          <>
            <Kicker>{totalMatches} MATCH{totalMatches === 1 ? '' : 'ES'} FOUND</Kicker>

            {results.transactions.length > 0 && (
              <View style={{ gap: 8 }}>
                <Kicker>TRANSACTIONS ({results.transactions.length})</Kicker>
                <CredCard>
                  {results.transactions.map((tx, idx) => (
                    <Pressable
                      key={tx.id}
                      onPress={() =>
                        router.push({
                          pathname: '/(tabs)/activity',
                          params: { search: tx.description },
                        })
                      }
                      style={({ pressed }) => ({
                        borderTopWidth: idx === 0 ? 0 : 1,
                        borderTopColor: colors.divider,
                        paddingHorizontal: 14,
                        paddingVertical: 12,
                        backgroundColor: pressed ? colors.surfaceElevated : colors.surface,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                      })}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                        <Receipt size={15} color={colors.inkMuted} />
                        <View style={{ flex: 1 }}>
                          <Text
                            numberOfLines={1}
                            style={{ fontFamily: FONTS.sansSemiBold, fontSize: 13.5, color: colors.ink }}
                          >
                            {tx.description}
                          </Text>
                          <Text style={{ fontFamily: FONTS.monoMedium, fontSize: 10.5, color: colors.inkMuted, marginTop: 2 }}>
                            {formatDateIN(tx.date)} · {tx.type.replace('_', ' ').toUpperCase()}
                          </Text>
                        </View>
                      </View>
                      <MoneyText
                        paise={tx.amountPaise}
                        tone={tx.type === 'income' ? 'income' : tx.type === 'expense' ? 'expense' : 'default'}
                        size={13.5}
                      />
                    </Pressable>
                  ))}
                </CredCard>
              </View>
            )}

            {results.people.length > 0 && (
              <View style={{ gap: 8 }}>
                <Kicker>PEOPLE ({results.people.length})</Kicker>
                <CredCard>
                  {results.people.map((person, idx) => (
                    <Pressable
                      key={person.id}
                      onPress={() => router.push(`/people/${person.id}`)}
                      style={({ pressed }) => ({
                        borderTopWidth: idx === 0 ? 0 : 1,
                        borderTopColor: colors.divider,
                        paddingHorizontal: 14,
                        paddingVertical: 12,
                        backgroundColor: pressed ? colors.surfaceElevated : colors.surface,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                      })}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                        <Users size={15} color={colors.inkSecondary} />
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 14, color: colors.ink }}>
                            {person.name}
                          </Text>
                          {person.description ? (
                            <Text
                              numberOfLines={1}
                              style={{ fontFamily: FONTS.sansRegular, fontSize: 12, color: colors.inkMuted, marginTop: 1 }}
                            >
                              {person.description}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                      <ChevronRight size={15} color={colors.inkMuted} />
                    </Pressable>
                  ))}
                </CredCard>
              </View>
            )}

            {results.loans.length > 0 && (
              <View style={{ gap: 8 }}>
                <Kicker>LOANS ({results.loans.length})</Kicker>
                <CredCard>
                  {results.loans.map((loan, idx) => (
                    <Pressable
                      key={loan.id}
                      onPress={() => router.push(`/loans/${loan.id}`)}
                      style={({ pressed }) => ({
                        borderTopWidth: idx === 0 ? 0 : 1,
                        borderTopColor: colors.divider,
                        paddingHorizontal: 14,
                        paddingVertical: 12,
                        backgroundColor: pressed ? colors.surfaceElevated : colors.surface,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                      })}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                        <Landmark size={15} color={colors.inkSecondary} />
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 14, color: colors.ink }}>
                            {loan.name}
                          </Text>
                          <Text style={{ fontFamily: FONTS.monoMedium, fontSize: 10.5, color: colors.inkMuted, marginTop: 2 }}>
                            {loan.lender.toUpperCase()}
                          </Text>
                        </View>
                      </View>
                      <CredBadge label={loan.status.toUpperCase()} />
                    </Pressable>
                  ))}
                </CredCard>
              </View>
            )}

            {results.categories.length > 0 && (
              <View style={{ gap: 8 }}>
                <Kicker>CATEGORIES ({results.categories.length})</Kicker>
                <CredCard>
                  {results.categories.map((cat, idx) => (
                    <Pressable
                      key={cat.id}
                      onPress={() =>
                        router.push({
                          pathname: '/(tabs)/activity',
                          params: { search: cat.name },
                        })
                      }
                      style={({ pressed }) => ({
                        borderTopWidth: idx === 0 ? 0 : 1,
                        borderTopColor: colors.divider,
                        paddingHorizontal: 14,
                        paddingVertical: 12,
                        backgroundColor: pressed ? colors.surfaceElevated : colors.surface,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                      })}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                        <Tag size={14} color={colors.inkSecondary} />
                        <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 14, color: colors.ink }}>
                          {cat.name}
                        </Text>
                      </View>
                      <CredBadge
                        label={cat.kind.toUpperCase()}
                        tone={cat.kind === 'income' ? 'success' : 'muted'}
                      />
                    </Pressable>
                  ))}
                </CredCard>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
