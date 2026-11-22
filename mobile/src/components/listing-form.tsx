import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Card, Notice, TextField } from '@/components/ui';
import { conditions } from '@/lib/constants';
import { TOP_CATEGORIES, categoryLabel, categoryObjectId } from '@/lib/categories';
import { colors, radius, spacing, text } from '@/lib/theme';
import { uploadImage } from '@/lib/media';

interface PickedImage {
  uri: string;
  size: number;
}

export interface ListingFormResult {
  title: string;
  description: string;
  price: number;
  condition: string;
  categoryId: string;
  district: string;
  geo: { type: 'Point'; coordinates: [number, number] };
  mediaIds: string[];
}

const DHAKA_CENTER: [number, number] = [90.4125, 23.8103];

export function ListingForm(props: {
  initial?: {
    title: string;
    description: string;
    price: number;
    condition: string;
    categoryId: string;
    district: string;
  };
  submitLabel: string;
  requireMedia: boolean;
  busy: boolean;
  error: string | null;
  onSubmit: (payload: ListingFormResult) => void;
}) {
  const [title, setTitle] = useState(props.initial?.title ?? '');
  const [description, setDescription] = useState(props.initial?.description ?? '');
  const [price, setPrice] = useState(props.initial ? String(props.initial.price) : '');
  const [condition, setCondition] = useState(props.initial?.condition ?? 'good');
  const [district, setDistrict] = useState(props.initial?.district ?? 'Dhaka');
  const [categoryId, setCategoryId] = useState(props.initial?.categoryId ?? '');
  const [images, setImages] = useState<PickedImage[]>([]);
  const [categories, setCategories] = useState<{ slug: string; label: string; id: string }[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);
  const [step, setStep] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all(
      TOP_CATEGORIES.map(async (category) => ({
        slug: category.slug,
        label: categoryLabel(category),
        id: await categoryObjectId(category.slug),
      })),
    ).then((resolved) => {
      if (active) setCategories(resolved);
    });
    return () => {
      active = false;
    };
  }, []);

  const selectedCategory = useMemo(
    () => categories.find((category) => category.id === categoryId) ?? null,
    [categories, categoryId],
  );

  const pickImages = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setLocalError('Photo permission is required to add listing images.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: 5,
      quality: 0.75,
    });
    if (result.canceled) return;
    setImages(
      result.assets.slice(0, 5).map((asset) => ({ uri: asset.uri, size: asset.fileSize ?? 0 })),
    );
  };

  const submit = async () => {
    setLocalError(null);
    const numericPrice = Number(price.replace(/[^\d]/g, ''));
    if (!title.trim() || title.trim().length < 5) {
      setLocalError('Title must be at least 5 characters.');
      return;
    }
    if (!description.trim() || description.trim().length < 20) {
      setLocalError('Description must be at least 20 characters.');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 10) {
      setLocalError('Enter a valid price (minimum ৳10).');
      return;
    }
    if (!selectedCategory) {
      setLocalError('Choose a category.');
      return;
    }
    if (props.requireMedia && images.length === 0) {
      setLocalError('At least one photo is required.');
      return;
    }

    setStep('Preparing location…');
    let coordinates: [number, number] = DHAKA_CENTER;
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.granted) {
        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        coordinates = [position.coords.longitude, position.coords.latitude];
      }
    } catch {
      // Fall back to the district centre; listings still pass the geo validator.
    }

    try {
      const mediaIds: string[] = [];
      for (const [index, image] of images.entries()) {
        setStep(`Uploading photo ${index + 1}/${images.length}…`);
        mediaIds.push(
          await uploadImage({ purpose: 'listing', uri: image.uri, sizeBytes: image.size }),
        );
      }
      setStep(null);
      props.onSubmit({
        title: title.trim(),
        description: description.trim(),
        price: numericPrice,
        condition,
        categoryId: selectedCategory.id,
        district: district.trim(),
        geo: { type: 'Point', coordinates },
        mediaIds,
      });
    } catch {
      setStep(null);
      setLocalError('Photo upload failed. Try again on a stable connection.');
    }
  };

  return (
    <View style={styles.root}>
      {props.error ? <Notice tone="danger">{props.error}</Notice> : null}
      {localError ? <Notice tone="danger">{localError}</Notice> : null}

      <Card>
        <TextField label="Title" value={title} onChangeText={setTitle} maxLength={120} editable={!props.busy} />
        <TextField
          label="Description"
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={5}
          style={styles.multiline}
          maxLength={4000}
          editable={!props.busy}
        />
        <TextField
          label="Price (৳)"
          value={price}
          onChangeText={setPrice}
          keyboardType="number-pad"
          editable={!props.busy}
        />
        <TextField label="District" value={district} onChangeText={setDistrict} editable={!props.busy} />
      </Card>

      <Text style={text.label}>Condition</Text>
      <View style={styles.chips}>
        {conditions.map((item) => (
          <Pressable
            key={item.value}
            accessibilityRole="button"
            accessibilityState={{ selected: condition === item.value }}
            onPress={() => setCondition(item.value)}
            style={[styles.chip, condition === item.value && styles.chipActive]}
          >
            <Text style={[styles.chipLabel, condition === item.value && styles.chipLabelActive]}>
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={text.label}>Category</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {categories.map((category) => (
          <Pressable
            key={category.slug}
            accessibilityRole="button"
            accessibilityState={{ selected: categoryId === category.id }}
            onPress={() => setCategoryId(category.id)}
            style={[styles.chip, categoryId === category.id && styles.chipActive]}
          >
            <Text style={[styles.chipLabel, categoryId === category.id && styles.chipLabelActive]}>
              {category.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <Text style={text.label}>Photos ({images.length}/5)</Text>
      <Button
        label={images.length > 0 ? 'Replace photos' : 'Add photos'}
        variant="secondary"
        onPress={() => void pickImages()}
        disabled={props.busy}
      />
      <Text style={text.caption}>
        প্রথম ছবিটিই প্রধান ছবি হিসেবে দেখাবে। ভালো আলোতে তোলা ছবি বেশি বিক্রি হয়।
      </Text>

      <Button label={props.submitLabel} onPress={() => void submit()} loading={props.busy} />
      {step ? <Text style={text.caption}>{step}</Text> : null}
      <Notice>লিস্টিং প্রকাশের আগে মডারেশন যাচাই হতে পারে। নিষিদ্ধ পণ্য পোস্ট করলে অ্যাকাউন্ট সাসপেন্ড হতে পারে।</Notice>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  multiline: { minHeight: 110, textAlignVertical: 'top', paddingTop: spacing.md },
  chips: { flexDirection: 'row', gap: spacing.sm, paddingVertical: spacing.xs },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
  },
  chipActive: { backgroundColor: colors.brand600, borderColor: colors.brand600 },
  chipLabel: { fontSize: 13, fontWeight: '600', color: colors.ink600 },
  chipLabelActive: { color: '#fff' },
});
